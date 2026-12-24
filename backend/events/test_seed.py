"""Tests for the idempotent seed_demo command and environment guardrails."""

from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase, override_settings

from accounts.models import User
from checkins.models import CheckInLog
from events.models import Event, EventStaff
from orders.models import Order
from tickets.models import Ticket


class SeedDemoCommandTests(TestCase):
    """Verify seed_demo creates full realistic data idempotently and blocks production."""

    @override_settings(ENVIRONMENT="development", DEBUG=True)
    def test_seed_demo_is_idempotent_and_creates_required_records(self) -> None:
        out = StringIO()
        call_command("seed_demo", stdout=out)

        self.assertEqual(User.objects.filter(role=User.Role.ORGANIZER).count(), 2)
        self.assertEqual(User.objects.filter(role=User.Role.ATTENDEE).count(), 2)
        self.assertEqual(User.objects.filter(role=User.Role.DOOR_STAFF).count(), 2)
        self.assertGreaterEqual(Event.objects.count(), 6)
        self.assertTrue(Event.objects.filter(status=Event.Status.PUBLISHED).exists())
        self.assertTrue(Event.objects.filter(status=Event.Status.DRAFT).exists())

        sold_out = Event.objects.get(title="Product Design & UX Systems Intensive")
        self.assertEqual(Ticket.objects.filter(event=sold_out).count(), sold_out.quantity)

        self.assertTrue(Order.objects.filter(payment_status=Order.PaymentStatus.SUCCESS).exists())
        self.assertTrue(Ticket.objects.filter(status=Ticket.Status.USED).exists())
        self.assertTrue(Ticket.objects.filter(status=Ticket.Status.VALID).exists())
        self.assertTrue(EventStaff.objects.exists())
        self.assertTrue(CheckInLog.objects.filter(result=CheckInLog.Result.ADMIT).exists())

        first_counts = (
            User.objects.count(),
            Event.objects.count(),
            Order.objects.count(),
            Ticket.objects.count(),
            EventStaff.objects.count(),
            CheckInLog.objects.count(),
        )

        # Running a second time must not duplicate any records
        call_command("seed_demo", stdout=StringIO())
        second_counts = (
            User.objects.count(),
            Event.objects.count(),
            Order.objects.count(),
            Ticket.objects.count(),
            EventStaff.objects.count(),
            CheckInLog.objects.count(),
        )
        self.assertEqual(first_counts, second_counts)

    @override_settings(ENVIRONMENT="production", DEBUG=False)
    def test_seed_demo_refuses_to_run_in_production(self) -> None:
        with self.assertRaises(CommandError):
            call_command("seed_demo", stdout=StringIO())
        self.assertEqual(User.objects.count(), 0)
