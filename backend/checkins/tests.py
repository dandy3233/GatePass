"""Check-in business logic and PostgreSQL concurrency tests."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
import threading

from django.db import connections
from django.test import TestCase, TransactionTestCase
from django.utils import timezone

from accounts.models import User
from checkins.models import CheckInLog
from checkins.services import process_check_in
from events.models import Event, EventStaff
from orders.services import create_reservation, process_simulated_payment
from tickets.models import Ticket


class CheckInBusinessLogicTests(TestCase):
    """Verify single-use admission, rejection reasons, and audit logging."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="checkin-org@gatepass.et",
            full_name="Organizer",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.attendee = User.objects.create_user(
            email="checkin-att@gatepass.et",
            full_name="Meron Attendee",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.assigned_staff = User.objects.create_user(
            email="staff1@gatepass.et",
            full_name="Assigned Staff",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )
        self.unassigned_staff = User.objects.create_user(
            email="staff2@gatepass.et",
            full_name="Unassigned Staff",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )

        starts_at = timezone.now() + timedelta(days=1)
        ends_at = starts_at + timedelta(hours=4)
        self.event1 = Event.objects.create(
            organizer=self.organizer,
            title="Addis Music Fest",
            description="Music night",
            venue="Ghion Hotel",
            starts_at=starts_at,
            ends_at=ends_at,
            ticket_price=Decimal("400.00"),
            quantity=10,
            status=Event.Status.PUBLISHED,
        )
        self.event2 = Event.objects.create(
            organizer=self.organizer,
            title="Startup Demo Day",
            description="Founders pitch",
            venue="IceAddis",
            starts_at=starts_at,
            ends_at=ends_at,
            ticket_price=Decimal("200.00"),
            quantity=10,
            status=Event.Status.PUBLISHED,
        )
        EventStaff.objects.create(event=self.event1, user=self.assigned_staff)

        res = create_reservation(
            attendee=self.attendee,
            event_id=self.event1.id,
            quantity=1,
            idempotency_key="checkin-ticket-1",
        )
        pay_res = process_simulated_payment(
            order_id=res.order.id,
            attendee=self.attendee,
            outcome="SUCCEED",
        )
        self.ticket = pay_res.tickets[0]

    def test_valid_ticket_is_admitted_and_logged(self) -> None:
        result = process_check_in(
            staff=self.assigned_staff,
            event_id=self.event1.id,
            submitted_code=self.ticket.code.lower(),  # verify case-insensitive trimming
        )
        self.assertTrue(result.admitted)
        self.assertEqual(result.result, CheckInLog.Result.ADMIT)
        self.assertEqual(result.reason, CheckInLog.Reason.NONE)
        self.assertEqual(result.attendee_name, "Meron Attendee")
        self.assertIsNotNone(result.checked_in_at)

        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.USED)
        self.assertEqual(self.ticket.used_by, self.assigned_staff)

        log = CheckInLog.objects.get()
        self.assertEqual(log.result, CheckInLog.Result.ADMIT)
        self.assertEqual(log.ticket, self.ticket)

    def test_already_used_ticket_is_refused_with_previous_timestamp(self) -> None:
        first = process_check_in(
            staff=self.assigned_staff,
            event_id=self.event1.id,
            submitted_code=self.ticket.code,
        )
        second = process_check_in(
            staff=self.assigned_staff,
            event_id=self.event1.id,
            submitted_code=self.ticket.code,
        )
        self.assertFalse(second.admitted)
        self.assertEqual(second.result, CheckInLog.Result.REFUSED)
        self.assertEqual(second.reason, CheckInLog.Reason.ALREADY_USED)
        self.assertEqual(second.previous_used_at, first.checked_in_at)
        self.assertEqual(CheckInLog.objects.count(), 2)

    def test_unknown_code_is_refused_and_logged(self) -> None:
        result = process_check_in(
            staff=self.assigned_staff,
            event_id=self.event1.id,
            submitted_code="GP-ZZZZ-9999",
        )
        self.assertFalse(result.admitted)
        self.assertEqual(result.reason, CheckInLog.Reason.UNKNOWN_CODE)
        log = CheckInLog.objects.get()
        self.assertEqual(log.result, CheckInLog.Result.REFUSED)
        self.assertEqual(log.reason, CheckInLog.Reason.UNKNOWN_CODE)
        self.assertIsNone(log.ticket)

    def test_wrong_event_ticket_is_refused_without_consuming_ticket(self) -> None:
        EventStaff.objects.create(event=self.event2, user=self.assigned_staff)
        result = process_check_in(
            staff=self.assigned_staff,
            event_id=self.event2.id,
            submitted_code=self.ticket.code,
        )
        self.assertFalse(result.admitted)
        self.assertEqual(result.reason, CheckInLog.Reason.WRONG_EVENT)

        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.VALID)
        self.assertEqual(CheckInLog.objects.get().reason, CheckInLog.Reason.WRONG_EVENT)

    def test_unassigned_staff_is_refused_and_logged(self) -> None:
        result = process_check_in(
            staff=self.unassigned_staff,
            event_id=self.event1.id,
            submitted_code=self.ticket.code,
        )
        self.assertFalse(result.admitted)
        self.assertEqual(result.reason, CheckInLog.Reason.UNAUTHORIZED_STAFF)

        self.ticket.refresh_from_db()
        self.assertEqual(self.ticket.status, Ticket.Status.VALID)
        self.assertEqual(
            CheckInLog.objects.get().reason,
            CheckInLog.Reason.UNAUTHORIZED_STAFF,
        )


class ConcurrentCheckInTests(TransactionTestCase):
    """Verify PostgreSQL atomic conditional UPDATE prevents double entry."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="cc-org@gatepass.et",
            full_name="CC Org",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.attendee = User.objects.create_user(
            email="cc-att@gatepass.et",
            full_name="CC Attendee",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.staff = User.objects.create_user(
            email="cc-staff@gatepass.et",
            full_name="CC Staff",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )
        starts_at = timezone.now() + timedelta(days=1)
        self.event = Event.objects.create(
            organizer=self.organizer,
            title="Simultaneous Scan Event",
            description="Concurrency gate check",
            venue="Friendship Park",
            starts_at=starts_at,
            ends_at=starts_at + timedelta(hours=3),
            ticket_price=Decimal("300.00"),
            quantity=10,
            status=Event.Status.PUBLISHED,
        )
        EventStaff.objects.create(event=self.event, user=self.staff)
        res = create_reservation(
            attendee=self.attendee,
            event_id=self.event.id,
            quantity=1,
            idempotency_key="cc-checkin-key",
        )
        self.ticket = process_simulated_payment(
            order_id=res.order.id,
            attendee=self.attendee,
            outcome="SUCCEED",
        ).tickets[0]

    def test_simultaneous_checkins_of_same_ticket_admit_exactly_once(self) -> None:
        workers = 6
        barrier = threading.Barrier(workers)

        def scan(_: int) -> tuple[bool, str]:
            connections.close_all()
            try:
                barrier.wait(timeout=10)
                res = process_check_in(
                    staff=self.staff,
                    event_id=self.event.id,
                    submitted_code=self.ticket.code,
                )
                return res.admitted, res.reason
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=workers) as pool:
            outcomes = list(pool.map(scan, range(workers)))

        admitted = [o for o in outcomes if o[0] is True]
        refused = [o for o in outcomes if o[0] is False]

        self.assertEqual(len(admitted), 1)
        self.assertEqual(len(refused), workers - 1)
        self.assertTrue(all(reason == CheckInLog.Reason.ALREADY_USED for _, reason in refused))
        self.assertEqual(
            CheckInLog.objects.filter(event=self.event, result=CheckInLog.Result.ADMIT).count(),
            1,
        )
        self.assertEqual(
            CheckInLog.objects.filter(event=self.event, result=CheckInLog.Result.REFUSED).count(),
            workers - 1,
        )
