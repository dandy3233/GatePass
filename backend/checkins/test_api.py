"""REST API tests for door staff event visibility and atomic check-in."""

from datetime import timedelta
from decimal import Decimal

from django.core import mail
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from checkins.models import CheckInLog
from events.models import Event, EventStaff
from orders.services import create_reservation, process_simulated_payment


class StaffCheckInApiTests(APITestCase):
    """Verify door staff event isolation and ADMIT/REFUSED check-in responses."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="staffapi-org@gatepass.et",
            full_name="Organizer",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.attendee = User.objects.create_user(
            email="staffapi-att@gatepass.et",
            full_name="Selam Attendee",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.staff_assigned = User.objects.create_user(
            email="staffapi-1@gatepass.et",
            full_name="Staff Assigned",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )
        self.staff_other = User.objects.create_user(
            email="staffapi-2@gatepass.et",
            full_name="Staff Unassigned",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )

        starts = timezone.now() + timedelta(days=2)
        self.assigned_event = Event.objects.create(
            organizer=self.organizer,
            title="Assigned Summit",
            description="Main event",
            venue="Millennium Hall",
            starts_at=starts,
            ends_at=starts + timedelta(hours=5),
            ticket_price=Decimal("500.00"),
            quantity=10,
            status=Event.Status.PUBLISHED,
        )
        self.unassigned_event = Event.objects.create(
            organizer=self.organizer,
            title="Unassigned Gala",
            description="Private event",
            venue="Sheraton",
            starts_at=starts,
            ends_at=starts + timedelta(hours=4),
            ticket_price=Decimal("1000.00"),
            quantity=10,
            status=Event.Status.PUBLISHED,
        )
        EventStaff.objects.create(event=self.assigned_event, user=self.staff_assigned)

        res = create_reservation(
            attendee=self.attendee,
            event_id=self.assigned_event.id,
            quantity=1,
            idempotency_key="staff-api-tkt",
        )
        self.ticket = process_simulated_payment(
            order_id=res.order.id,
            attendee=self.attendee,
            outcome="SUCCEED",
        ).tickets[0]

    def test_door_staff_only_sees_assigned_events(self) -> None:
        self.client.force_authenticate(user=self.staff_assigned)
        res = self.client.get(reverse("staff-event-list"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        ids = [e["id"] for e in res.data]
        self.assertEqual(ids, [self.assigned_event.id])

    def test_checkin_admit_then_already_used_and_unauthorized_staff(self) -> None:
        self.client.force_authenticate(user=self.staff_assigned)
        admit_res = self.client.post(
            reverse("staff-check-in"),
            {"event_id": self.assigned_event.id, "code": self.ticket.code},
            format="json",
        )
        self.assertEqual(admit_res.status_code, status.HTTP_200_OK)
        self.assertTrue(admit_res.data["admitted"])
        self.assertEqual(admit_res.data["result"], CheckInLog.Result.ADMIT)
        self.assertEqual(admit_res.data["attendee_name"], "Selam Attendee")

        reuse_res = self.client.post(
            reverse("staff-check-in"),
            {"event_id": self.assigned_event.id, "code": self.ticket.code},
            format="json",
        )
        self.assertEqual(reuse_res.status_code, status.HTTP_200_OK)
        self.assertFalse(reuse_res.data["admitted"])
        self.assertEqual(reuse_res.data["reason"], CheckInLog.Reason.ALREADY_USED)
        self.assertIsNotNone(reuse_res.data["previous_used_at"])

        # Unassigned staff receives 403
        self.client.force_authenticate(user=self.staff_other)
        unauth_res = self.client.post(
            reverse("staff-check-in"),
            {"event_id": self.assigned_event.id, "code": self.ticket.code},
            format="json",
        )
        self.assertEqual(unauth_res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(unauth_res.data["reason"], CheckInLog.Reason.UNAUTHORIZED_STAFF)

    def test_non_staff_roles_cannot_use_staff_endpoints(self) -> None:
        for user in [self.attendee, self.organizer]:
            self.client.force_authenticate(user=user)
            self.assertEqual(
                self.client.get(reverse("staff-event-list")).status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(
                self.client.post(
                    reverse("staff-check-in"),
                    {"event_id": self.assigned_event.id, "code": self.ticket.code},
                    format="json",
                ).status_code,
                status.HTTP_403_FORBIDDEN,
            )

    def test_assigned_staff_walk_up_sale_issues_ticket_sends_email_and_guards_capacity(self) -> None:
        url = reverse("staff-event-sell", args=[self.assigned_event.id])
        mail.outbox.clear()

        # Unassigned staff, attendee, and organizer are blocked (403)
        for user in [self.staff_other, self.attendee, self.organizer]:
            self.client.force_authenticate(user=user)
            res = self.client.post(
                url,
                {
                    "full_name": "Walk In Guest",
                    "phone_number": "0922334455",
                    "email": "guest@example.com",
                    "quantity": 1,
                    "payment_method": "CASH",
                },
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Assigned staff sells 2 tickets to a new walk-in guest
        self.client.force_authenticate(user=self.staff_assigned)
        sale_res = self.client.post(
            url,
            {
                "full_name": "Walk In Guest",
                "phone_number": "0922334455",
                "email": "guest@example.com",
                "quantity": 2,
                "payment_method": "TELEBIRR",
            },
            format="json",
        )
        self.assertEqual(sale_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(sale_res.data["order"]["tickets"]), 2)
        self.assertEqual(sale_res.data["attendee"]["phone_number"], "+251922334455")
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["guest@example.com"])

        # Attempting to sell more than remaining capacity (10 - 1 - 2 = 7) is rejected (409)
        over_res = self.client.post(
            url,
            {
                "full_name": "Overflow Guest",
                "phone_number": "0933445566",
                "quantity": 8,
                "payment_method": "CASH",
            },
            format="json",
        )
        self.assertEqual(over_res.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(over_res.data["code"], "INSUFFICIENT_CAPACITY")

        # Cannot issue walk-up ticket to an organizer/staff email
        bad_role_res = self.client.post(
            url,
            {
                "full_name": "Wrong Role",
                "phone_number": "0944556677",
                "email": self.organizer.email,
                "quantity": 1,
                "payment_method": "CASH",
            },
            format="json",
        )
        self.assertEqual(bad_role_res.status_code, status.HTTP_403_FORBIDDEN)

        # Issued ticket can be checked in immediately
        issued_code = sale_res.data["order"]["tickets"][0]["code"]
        admit = self.client.post(
            reverse("staff-check-in"),
            {"event_id": self.assigned_event.id, "code": issued_code},
            format="json",
        )
        self.assertEqual(admit.status_code, status.HTTP_200_OK)
        self.assertTrue(admit.data["admitted"])
