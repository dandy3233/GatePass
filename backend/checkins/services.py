"""Atomic single-use ticket check-in service."""

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
import uuid

from django.db import transaction
from django.utils import timezone

from accounts.models import User
from accounts.utils import normalize_phone_number
from checkins.models import CheckInLog
from config.exceptions import (
    EventUnavailableError,
    ForbiddenError,
    FreePassLimitError,
    InsufficientCapacityError,
    NotFoundError,
    ValidationDomainError,
)
from events.models import Event, EventStaff
from events.services import get_event_capacity_stats
from orders.models import Order
from orders.services import _has_existing_free_pass
from tickets.models import Ticket
from tickets.services import issue_tickets_for_order


@dataclass(frozen=True)
class CheckInResult:
    admitted: bool
    result: str
    reason: str
    submitted_code: str
    event_id: int
    event_title: str
    ticket_code: str | None = None
    attendee_name: str | None = None
    attendee_email: str | None = None
    checked_in_at: datetime | None = None
    previous_used_at: datetime | None = None


def process_check_in(
    *,
    staff: User,
    event_id: int,
    submitted_code: str,
) -> CheckInResult:
    """Validate staff authorization and atomically admit a single-use ticket."""
    normalized_code = submitted_code.strip().upper()

    try:
        event = Event.objects.get(pk=event_id)
    except Event.DoesNotExist as exc:
        raise NotFoundError("Event not found.") from exc

    is_assigned = (
        staff.role == User.Role.DOOR_STAFF
        and staff.is_active
        and EventStaff.objects.filter(event_id=event.id, user_id=staff.id).exists()
    )
    if not is_assigned:
        CheckInLog.objects.create(
            event=event,
            staff=staff,
            ticket=None,
            submitted_code=normalized_code,
            result=CheckInLog.Result.REFUSED,
            reason=CheckInLog.Reason.UNAUTHORIZED_STAFF,
        )
        return CheckInResult(
            admitted=False,
            result=CheckInLog.Result.REFUSED,
            reason=CheckInLog.Reason.UNAUTHORIZED_STAFF,
            submitted_code=normalized_code,
            event_id=event.id,
            event_title=event.title,
        )

    with transaction.atomic():
        now = timezone.now()
        updated_rows = Ticket.objects.filter(
            code=normalized_code,
            event_id=event.id,
            status=Ticket.Status.VALID,
        ).update(
            status=Ticket.Status.USED,
            used_at=now,
            used_by_id=staff.id,
        )

        if updated_rows == 1:
            ticket = Ticket.objects.select_related("attendee", "event").get(
                code=normalized_code
            )
            CheckInLog.objects.create(
                event=event,
                staff=staff,
                ticket=ticket,
                submitted_code=normalized_code,
                result=CheckInLog.Result.ADMIT,
                reason=CheckInLog.Reason.NONE,
            )
            return CheckInResult(
                admitted=True,
                result=CheckInLog.Result.ADMIT,
                reason=CheckInLog.Reason.NONE,
                submitted_code=normalized_code,
                event_id=event.id,
                event_title=event.title,
                ticket_code=ticket.code,
                attendee_name=ticket.attendee.full_name,
                attendee_email=ticket.attendee.email,
                checked_in_at=ticket.used_at,
            )

        ticket = (
            Ticket.objects.select_related("attendee", "event")
            .filter(code=normalized_code)
            .first()
        )
        if ticket is None:
            reason = CheckInLog.Reason.UNKNOWN_CODE
            previous_used_at = None
        elif ticket.event_id != event.id:
            reason = CheckInLog.Reason.WRONG_EVENT
            previous_used_at = None
        else:
            reason = CheckInLog.Reason.ALREADY_USED
            previous_used_at = ticket.used_at

        CheckInLog.objects.create(
            event=event,
            staff=staff,
            ticket=ticket,
            submitted_code=normalized_code,
            result=CheckInLog.Result.REFUSED,
            reason=reason,
        )
        return CheckInResult(
            admitted=False,
            result=CheckInLog.Result.REFUSED,
            reason=reason,
            submitted_code=normalized_code,
            event_id=event.id,
            event_title=event.title,
            ticket_code=ticket.code if ticket else None,
            attendee_name=ticket.attendee.full_name if ticket else None,
            attendee_email=ticket.attendee.email if ticket else None,
            previous_used_at=previous_used_at,
        )


@dataclass(frozen=True)
class WalkUpSaleResult:
    order: Order
    tickets: list[Ticket]
    attendee: User
    delivery_email: str


def process_walk_up_sale(
    *,
    staff: User,
    event_id: int,
    full_name: str,
    phone_number: str,
    email: str | None = None,
    quantity: int = 1,
    payment_method: str = "CASH",
) -> WalkUpSaleResult:
    """Sell walk-up tickets at the door on behalf of a guest without overselling capacity."""
    if staff.role != User.Role.DOOR_STAFF or not staff.is_active:
        raise ForbiddenError("Only active door staff can process walk-up ticket sales.")

    if quantity < 1 or quantity > 10:
        raise ValidationDomainError("Quantity must be between 1 and 10 tickets.")

    cleaned_name = full_name.strip()
    if len(cleaned_name) < 2:
        raise ValidationDomainError("Guest full name must be at least 2 characters.")

    try:
        normalized_phone = normalize_phone_number(phone_number)
    except ValueError as exc:
        raise ValidationDomainError(str(exc)) from exc

    cleaned_email = (email or "").strip().lower()

    with transaction.atomic():
        try:
            event = Event.objects.select_for_update().get(pk=event_id)
        except Event.DoesNotExist as exc:
            raise NotFoundError("Event not found.") from exc

        is_assigned = EventStaff.objects.filter(
            event_id=event.id, user_id=staff.id
        ).exists()
        if not is_assigned:
            raise ForbiddenError("You are not assigned to sell tickets for this event.")

        now = timezone.now()
        if event.status != Event.Status.PUBLISHED:
            raise EventUnavailableError("Walk-up sales are only available for published events.")
        if event.ends_at <= now:
            raise EventUnavailableError("This event has already ended.")

        # Resolve or create ATTENDEE account for the walk-in guest
        by_phone = User.objects.filter(phone_number=normalized_phone).first()
        by_email = (
            User.objects.filter(email__iexact=cleaned_email).first()
            if cleaned_email
            else None
        )

        if by_phone and by_email and by_phone.id != by_email.id:
            raise ValidationDomainError(
                "This phone number and email belong to two different accounts."
            )

        attendee = by_phone or by_email
        if attendee is not None:
            if attendee.role != User.Role.ATTENDEE:
                raise ForbiddenError(
                    "Walk-up tickets cannot be issued to an Organizer or Door Staff account. Use the guest's phone/email."
                )
            if (
                cleaned_email
                and attendee.email.endswith("@attendee.gatepass.et")
                and not User.objects.filter(email__iexact=cleaned_email)
                .exclude(pk=attendee.pk)
                .exists()
            ):
                attendee.email = cleaned_email
                attendee.save(update_fields=["email", "updated_at"])
        else:
            digits = "".join(ch for ch in normalized_phone if ch.isdigit())
            final_email = cleaned_email or f"phone.{digits}@attendee.gatepass.et"
            attendee = User.objects.create_user(
                email=final_email,
                phone_number=normalized_phone,
                full_name=cleaned_name,
                password=None,
                role=User.Role.ATTENDEE,
            )

        if event.ticket_price == Decimal("0.00"):
            if quantity != 1:
                raise FreePassLimitError(
                    "Free events are limited to 1 ticket per phone number."
                )
            if _has_existing_free_pass(
                event=event,
                attendee=attendee,
                normalized_phone=normalized_phone,
                now=now,
            ):
                raise FreePassLimitError(
                    "Limit reached: this phone number already has a free pass for this event."
                )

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
            payment_status=Order.PaymentStatus.SUCCESS,
            idempotency_key=f"door-{staff.id}-{payment_method.lower()}-{uuid.uuid4().hex}",
            expires_at=now,
        )
        tickets = issue_tickets_for_order(order)

    delivery_email = cleaned_email or attendee.email
    return WalkUpSaleResult(
        order=order,
        tickets=tickets,
        attendee=attendee,
        delivery_email=delivery_email,
    )
