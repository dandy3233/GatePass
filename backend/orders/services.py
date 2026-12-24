"""Transactional ticket reservation and simulated payment services."""

from dataclasses import dataclass
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.utils import timezone

from accounts.models import User
from config.exceptions import (
    EventUnavailableError,
    ForbiddenError,
    IdempotencyConflictError,
    InsufficientCapacityError,
    NotFoundError,
    OrderAlreadyProcessedError,
    ReservationExpiredError,
    ValidationDomainError,
)
from events.models import Event
from events.services import get_event_capacity_stats
from orders.models import Order
from tickets.models import Ticket
from tickets.services import issue_tickets_for_order

RESERVATION_TTL = timedelta(minutes=5)


@dataclass(frozen=True)
class ReservationResult:
    order: Order
    created: bool


@dataclass(frozen=True)
class PaymentResult:
    order: Order
    tickets: list[Ticket]
    succeeded: bool


def create_reservation(
    *,
    attendee: User,
    event_id: int,
    quantity: int,
    idempotency_key: str,
) -> ReservationResult:
    """Create a 5-minute pending order reservation without overselling capacity."""
    if attendee.role != User.Role.ATTENDEE:
        raise ForbiddenError("Only attendees can purchase tickets.")
    if quantity < 1:
        raise ValidationDomainError("Ticket quantity must be at least 1.")

    cleaned_key = idempotency_key.strip()
    if not cleaned_key:
        raise ValidationDomainError("An idempotency key is required.")

    with transaction.atomic():
        try:
            event = Event.objects.select_for_update().get(pk=event_id)
        except Event.DoesNotExist as exc:
            raise NotFoundError("Event not found.") from exc

        existing = Order.objects.filter(
            attendee=attendee,
            idempotency_key=cleaned_key,
        ).first()
        if existing is not None:
            if existing.event_id != event.id or existing.quantity != quantity:
                raise IdempotencyConflictError(
                    "Idempotency key has already been used for a different order."
                )
            return ReservationResult(order=existing, created=False)

        now = timezone.now()
        if event.status != Event.Status.PUBLISHED:
            raise EventUnavailableError("Tickets are only available for published events.")
        if event.ends_at <= now:
            raise EventUnavailableError("This event has already ended.")

        stats = get_event_capacity_stats(event, now=now)
        if quantity > stats.available_tickets:
            raise InsufficientCapacityError(
                f"Only {stats.available_tickets} ticket(s) remaining for this event.",
                extra={"available_tickets": stats.available_tickets},
            )

        total_amount = (event.ticket_price * Decimal(quantity)).quantize(Decimal("0.01"))
        order = Order.objects.create(
            attendee=attendee,
            event=event,
            quantity=quantity,
            total_amount=total_amount,
            payment_status=Order.PaymentStatus.PENDING,
            idempotency_key=cleaned_key,
            expires_at=now + RESERVATION_TTL,
        )
        return ReservationResult(order=order, created=True)


def process_simulated_payment(
    *,
    order_id: int,
    attendee: User,
    outcome: str,
) -> PaymentResult:
    """Process simulated payment with consistent Event -> Order lock ordering."""
    if attendee.role != User.Role.ATTENDEE:
        raise ForbiddenError("Only attendees can pay for orders.")

    normalized_outcome = outcome.strip().upper()
    if normalized_outcome not in {"SUCCEED", "FAIL"}:
        raise ValidationDomainError("Payment outcome must be SUCCEED or FAIL.")

    lookup = Order.objects.values("id", "event_id").filter(pk=order_id).first()
    if lookup is None:
        raise NotFoundError("Order not found.")

    expired_during_attempt = False
    event_unavailable_during_attempt = False

    with transaction.atomic():
        # Consistent lock ordering: Event FIRST, then Order (prevents deadlocks)
        event = Event.objects.select_for_update().get(pk=lookup["event_id"])
        order = Order.objects.select_for_update().get(pk=order_id)

        if order.attendee_id != attendee.id:
            raise ForbiddenError("You do not have permission to pay for this order.")

        if order.payment_status != Order.PaymentStatus.PENDING:
            raise OrderAlreadyProcessedError(
                f"Order is already {order.payment_status} and cannot be paid again.",
                extra={"payment_status": order.payment_status},
            )

        now = timezone.now()
        if order.expires_at <= now:
            order.payment_status = Order.PaymentStatus.EXPIRED
            order.save(update_fields=["payment_status", "updated_at"])
            expired_during_attempt = True
        elif event.status != Event.Status.PUBLISHED:
            order.payment_status = Order.PaymentStatus.FAILED
            order.save(update_fields=["payment_status", "updated_at"])
            event_unavailable_during_attempt = True
        elif normalized_outcome == "FAIL":
            order.payment_status = Order.PaymentStatus.FAILED
            order.save(update_fields=["payment_status", "updated_at"])
            return PaymentResult(order=order, tickets=[], succeeded=False)
        else:
            tickets = issue_tickets_for_order(order)
            order.payment_status = Order.PaymentStatus.SUCCESS
            order.save(update_fields=["payment_status", "updated_at"])
            return PaymentResult(order=order, tickets=tickets, succeeded=True)

    # Raised outside atomic() so the persisted EXPIRED / FAILED state commits cleanly
    if expired_during_attempt:
        raise ReservationExpiredError(
            "Your 5-minute ticket reservation has expired. Please create a new order."
        )
    if event_unavailable_during_attempt:
        raise EventUnavailableError(
            "This event is no longer published; payment was declined."
        )

    raise RuntimeError("Unexpected payment processing state.")
