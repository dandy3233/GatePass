"""Atomic single-use ticket check-in service."""

from dataclasses import dataclass
from datetime import datetime

from django.db import transaction
from django.utils import timezone

from accounts.models import User
from checkins.models import CheckInLog
from config.exceptions import NotFoundError
from events.models import Event, EventStaff
from tickets.models import Ticket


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
