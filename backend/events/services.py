"""Event management, capacity calculation, and staff assignment services."""

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Any

from django.db import transaction
from django.db.models import Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from accounts.models import User
from config.exceptions import (
    ForbiddenError,
    InvalidCapacityError,
    NotFoundError,
    ValidationDomainError,
)
from events.models import Event, EventStaff
from orders.models import Order
from tickets.models import Ticket


@dataclass(frozen=True)
class EventCapacityStats:
    total_quantity: int
    tickets_sold: int
    active_reserved: int
    available_tickets: int
    checked_in_count: int
    revenue: Decimal


def get_event_capacity_stats(
    event: Event, *, now: datetime | None = None
) -> EventCapacityStats:
    """Compute live capacity, sales, reservations, check-ins, and revenue."""
    current_time = now or timezone.now()

    tickets_sold = Ticket.objects.filter(event_id=event.id).count()
    checked_in_count = Ticket.objects.filter(
        event_id=event.id, status=Ticket.Status.USED
    ).count()
    active_reserved = (
        Order.objects.filter(
            event_id=event.id,
            payment_status=Order.PaymentStatus.PENDING,
            expires_at__gt=current_time,
        ).aggregate(total=Coalesce(Sum("quantity"), 0))["total"]
        or 0
    )
    revenue = (
        Order.objects.filter(
            event_id=event.id,
            payment_status=Order.PaymentStatus.SUCCESS,
        ).aggregate(total=Coalesce(Sum("total_amount"), Decimal("0.00")))["total"]
        or Decimal("0.00")
    )
    available_tickets = max(0, event.quantity - tickets_sold - active_reserved)

    return EventCapacityStats(
        total_quantity=event.quantity,
        tickets_sold=tickets_sold,
        active_reserved=active_reserved,
        available_tickets=available_tickets,
        checked_in_count=checked_in_count,
        revenue=revenue,
    )


def create_event(*, organizer: User, data: dict[str, Any]) -> Event:
    """Create a new event owned by an ORGANIZER user."""
    if organizer.role != User.Role.ORGANIZER:
        raise ForbiddenError("Only organizers can create events.")

    starts_at = data["starts_at"]
    ends_at = data["ends_at"]
    if ends_at <= starts_at:
        raise ValidationDomainError("End time must be after start time.")
    if Decimal(data["ticket_price"]) < Decimal("0.00"):
        raise ValidationDomainError("Ticket price cannot be negative.")
    if int(data["quantity"]) < 1:
        raise ValidationDomainError("Event capacity must be at least 1.")

    status_value = data.get("status", Event.Status.DRAFT)
    if status_value not in {Event.Status.DRAFT, Event.Status.PUBLISHED}:
        raise ValidationDomainError("New events can only be created as DRAFT or PUBLISHED.")

    event = Event.objects.create(
        organizer=organizer,
        title=data["title"].strip(),
        description=data["description"].strip(),
        category=data.get("category", Event.Category.TECH),
        venue=data["venue"].strip(),
        venue_map_url=(data.get("venue_map_url") or "").strip(),
        city=data.get("city", "Addis Ababa").strip(),
        starts_at=starts_at,
        ends_at=ends_at,
        cover_image=data.get("cover_image"),
        ticket_price=data["ticket_price"],
        quantity=data["quantity"],
        status=status_value,
        is_featured=bool(data.get("is_featured", False)),
    )
    return event


def update_event(*, organizer: User, event_id: int, data: dict[str, Any]) -> Event:
    """Update an organizer's event while protecting issued + active reserved capacity."""
    if organizer.role != User.Role.ORGANIZER:
        raise ForbiddenError("Only organizers can update events.")

    with transaction.atomic():
        try:
            event = Event.objects.select_for_update().get(pk=event_id)
        except Event.DoesNotExist as exc:
            raise NotFoundError("Event not found.") from exc

        if event.organizer_id != organizer.id:
            raise ForbiddenError("You do not have permission to edit this event.")

        starts_at = data.get("starts_at", event.starts_at)
        ends_at = data.get("ends_at", event.ends_at)
        if ends_at <= starts_at:
            raise ValidationDomainError("End time must be after start time.")

        if "ticket_price" in data and Decimal(data["ticket_price"]) < Decimal("0.00"):
            raise ValidationDomainError("Ticket price cannot be negative.")

        if "quantity" in data:
            new_quantity = int(data["quantity"])
            if new_quantity < 1:
                raise ValidationDomainError("Event capacity must be at least 1.")

            stats = get_event_capacity_stats(event)
            committed = stats.tickets_sold + stats.active_reserved
            if new_quantity < committed:
                raise InvalidCapacityError(
                    f"Cannot reduce event capacity to {new_quantity}; "
                    f"{committed} tickets are already sold or actively reserved.",
                    extra={"committed": committed, "requested_quantity": new_quantity},
                )

        updatable_fields = [
            "title",
            "description",
            "category",
            "venue",
            "venue_map_url",
            "city",
            "starts_at",
            "ends_at",
            "cover_image",
            "ticket_price",
            "quantity",
            "status",
            "is_featured",
        ]
        for field in updatable_fields:
            if field in data:
                val = data[field]
                if isinstance(val, str) and field in {"title", "description", "venue", "city"}:
                    val = val.strip()
                setattr(event, field, val)

        event.save()
        return event


def publish_event(*, organizer: User, event_id: int) -> Event:
    """Publish a draft event owned by the authenticated organizer."""
    if organizer.role != User.Role.ORGANIZER:
        raise ForbiddenError("Only organizers can publish events.")

    with transaction.atomic():
        try:
            event = Event.objects.select_for_update().get(pk=event_id)
        except Event.DoesNotExist as exc:
            raise NotFoundError("Event not found.") from exc

        if event.organizer_id != organizer.id:
            raise ForbiddenError("You do not have permission to publish this event.")

        if event.status == Event.Status.CANCELLED:
            raise ValidationDomainError("Cancelled events cannot be published.")
        if event.ends_at <= event.starts_at:
            raise ValidationDomainError("Event end time must be after start time.")

        event.status = Event.Status.PUBLISHED
        event.save(update_fields=["status", "updated_at"])
        return event


def assign_door_staff(
    *, organizer: User, event_id: int, staff_user_id: int | None = None, staff_email: str | None = None
) -> tuple[EventStaff, bool]:
    """Assign a DOOR_STAFF user to an event owned by the organizer."""
    if organizer.role != User.Role.ORGANIZER:
        raise ForbiddenError("Only organizers can assign door staff.")

    try:
        event = Event.objects.get(pk=event_id)
    except Event.DoesNotExist as exc:
        raise NotFoundError("Event not found.") from exc

    if event.organizer_id != organizer.id:
        raise ForbiddenError("You can only assign staff to your own events.")

    staff_user: User | None = None
    if staff_user_id is not None:
        staff_user = User.objects.filter(pk=staff_user_id).first()
    elif staff_email:
        staff_user = User.objects.filter(email__iexact=staff_email.strip()).first()

    if staff_user is None:
        raise NotFoundError("Door staff user not found.")
    if staff_user.role != User.Role.DOOR_STAFF:
        raise ValidationDomainError("Selected user does not have the DOOR_STAFF role.")
    if not staff_user.is_active:
        raise ValidationDomainError("Cannot assign an inactive door staff account.")

    assignment, created = EventStaff.objects.get_or_create(
        event=event,
        user=staff_user,
    )
    return assignment, created
