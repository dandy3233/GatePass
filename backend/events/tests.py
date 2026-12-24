"""Tests for Event and EventStaff models and database constraints."""

from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone

from accounts.models import User
from events.models import Event, EventStaff


class EventModelTests(TestCase):
    """Verify Event and EventStaff constraints and validation."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="org@gatepass.et",
            full_name="Abebe Organizer",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.staff = User.objects.create_user(
            email="staff@gatepass.et",
            full_name="Sara Door",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )
        self.attendee = User.objects.create_user(
            email="att@gatepass.et",
            full_name="Dawit Attendee",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.starts_at = timezone.now() + timedelta(days=5)
        self.ends_at = self.starts_at + timedelta(hours=4)

    def test_create_valid_event_and_assign_staff(self) -> None:
        event = Event.objects.create(
            organizer=self.organizer,
            title="Addis Tech Summit",
            description="Annual engineering conference.",
            category=Event.Category.TECH,
            venue="Millennium Hall",
            city="Addis Ababa",
            starts_at=self.starts_at,
            ends_at=self.ends_at,
            ticket_price=Decimal("450.00"),
            quantity=100,
            status=Event.Status.DRAFT,
        )
        assignment = EventStaff.objects.create(event=event, user=self.staff)
        self.assertEqual(assignment.event, event)
        self.assertEqual(assignment.user, self.staff)

    def test_duplicate_staff_assignment_raises_integrity_error(self) -> None:
        event = Event.objects.create(
            organizer=self.organizer,
            title="Addis Tech Summit",
            description="Annual engineering conference.",
            venue="Millennium Hall",
            starts_at=self.starts_at,
            ends_at=self.ends_at,
            ticket_price=Decimal("200.00"),
            quantity=50,
        )
        EventStaff.objects.create(event=event, user=self.staff)
        with self.assertRaises(IntegrityError):
            EventStaff.objects.create(event=event, user=self.staff)

    def test_event_database_constraints_prevent_invalid_price_quantity_or_dates(self) -> None:
        with self.assertRaises(IntegrityError), transaction.atomic():
            Event.objects.create(
                organizer=self.organizer,
                title="Bad Price",
                description="Negative price test",
                venue="Venue",
                starts_at=self.starts_at,
                ends_at=self.ends_at,
                ticket_price=Decimal("-10.00"),
                quantity=10,
            )

        with self.assertRaises(IntegrityError), transaction.atomic():
            Event.objects.create(
                organizer=self.organizer,
                title="Bad Quantity",
                description="Zero quantity test",
                venue="Venue",
                starts_at=self.starts_at,
                ends_at=self.ends_at,
                ticket_price=Decimal("100.00"),
                quantity=0,
            )

        with self.assertRaises(IntegrityError), transaction.atomic():
            Event.objects.create(
                organizer=self.organizer,
                title="Bad Dates",
                description="End before start",
                venue="Venue",
                starts_at=self.starts_at,
                ends_at=self.starts_at - timedelta(hours=1),
                ticket_price=Decimal("100.00"),
                quantity=10,
            )

    def test_staff_assignment_requires_door_staff_role(self) -> None:
        event = Event.objects.create(
            organizer=self.organizer,
            title="Addis Jazz Night",
            description="Live music.",
            venue="Skylight Hotel",
            starts_at=self.starts_at,
            ends_at=self.ends_at,
            ticket_price=Decimal("500.00"),
            quantity=200,
        )
        invalid_assignment = EventStaff(event=event, user=self.attendee)
        with self.assertRaises(ValidationError):
            invalid_assignment.full_clean()
