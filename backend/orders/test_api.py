"""REST API tests for attendee order reservation, payment, and ticket ownership."""

from datetime import timedelta
from decimal import Decimal

from django.core import mail
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from events.models import Event
from orders.models import Order


class OrderAndTicketApiTests(APITestCase):
    """Verify order/ticket endpoints and strict attendee object-level isolation."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="org-api@gatepass.et",
            full_name="Org Api",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.attendee_a = User.objects.create_user(
            email="atta@gatepass.et",
            full_name="Attendee A",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.attendee_b = User.objects.create_user(
            email="attb@gatepass.et",
            full_name="Attendee B",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.staff = User.objects.create_user(
            email="staff-api@gatepass.et",
            full_name="Door Staff",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )
        starts = timezone.now() + timedelta(days=4)
        self.event = Event.objects.create(
            organizer=self.organizer,
            title="Creative Workshop Addis",
            description="Design systems workshop.",
            category=Event.Category.WORKSHOP,
            venue="IceAddis",
            city="Addis Ababa",
            starts_at=starts,
            ends_at=starts + timedelta(hours=3),
            ticket_price=Decimal("350.00"),
            quantity=10,
            status=Event.Status.PUBLISHED,
        )

    def test_reserve_idempotency_pay_and_fetch_tickets_via_api(self) -> None:
        self.client.force_authenticate(user=self.attendee_a)

        order_res = self.client.post(
            reverse("order-list-create"),
            {
                "event_id": self.event.id,
                "quantity": 2,
                "idempotency_key": "api-idem-1",
            },
            format="json",
        )
        self.assertEqual(order_res.status_code, status.HTTP_201_CREATED)
        order_id = order_res.data["id"]
        self.assertEqual(order_res.data["total_amount"], "700.00")

        # Idempotent retry returns 200 with same order
        retry_res = self.client.post(
            reverse("order-list-create"),
            {
                "event_id": self.event.id,
                "quantity": 2,
                "idempotency_key": "api-idem-1",
            },
            format="json",
        )
        self.assertEqual(retry_res.status_code, status.HTTP_200_OK)
        self.assertEqual(retry_res.data["id"], order_id)

        pay_res = self.client.post(
            reverse("order-pay", args=[order_id]),
            {"outcome": "SUCCEED"},
            format="json",
        )
        self.assertEqual(pay_res.status_code, status.HTTP_200_OK)
        self.assertTrue(pay_res.data["succeeded"])
        self.assertEqual(len(pay_res.data["order"]["tickets"]), 2)
        self.assertTrue(pay_res.data["email_delivery"]["sent"])
        self.assertEqual(pay_res.data["email_delivery"]["recipient"], self.attendee_a.email)

        # Verify QR PNG images + ticket numbers were delivered to attendee's registered email
        self.assertEqual(len(mail.outbox), 1)
        sent_msg = mail.outbox[0]
        self.assertEqual(sent_msg.to, [self.attendee_a.email])
        for issued in pay_res.data["order"]["tickets"]:
            self.assertIn(issued["code"], sent_msg.body)
        png_attachments = [
            att for att in sent_msg.attachments if getattr(att, "get_content_type", lambda: "")() == "image/png"
        ]
        # Each ticket gets 1 inline CID PNG + 1 downloadable PNG attachment
        self.assertEqual(len(png_attachments), 4)

        tickets_res = self.client.get(reverse("ticket-list"))
        self.assertEqual(tickets_res.status_code, status.HTTP_200_OK)
        self.assertEqual(tickets_res.data["count"], 2)

        ticket_id = tickets_res.data["results"][0]["id"]
        ticket_detail = self.client.get(reverse("ticket-detail", args=[ticket_id]))
        self.assertEqual(ticket_detail.status_code, status.HTTP_200_OK)
        self.assertEqual(ticket_detail.data["qr_payload"], ticket_detail.data["code"])

    def test_attendee_a_cannot_access_attendee_b_orders_or_tickets(self) -> None:
        self.client.force_authenticate(user=self.attendee_a)
        order_res = self.client.post(
            reverse("order-list-create"),
            {"event_id": self.event.id, "quantity": 1, "idempotency_key": "a-order"},
            format="json",
        )
        order_id = order_res.data["id"]
        pay_res = self.client.post(
            reverse("order-pay", args=[order_id]),
            {"outcome": "SUCCEED"},
            format="json",
        )
        ticket_id = pay_res.data["order"]["tickets"][0]["id"]

        self.client.force_authenticate(user=self.attendee_b)
        self.assertEqual(
            self.client.get(reverse("order-detail", args=[order_id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                reverse("order-pay", args=[order_id]),
                {"outcome": "SUCCEED"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.get(reverse("ticket-detail", args=[ticket_id])).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        # List endpoints only return attendee_b's empty collections
        self.assertEqual(self.client.get(reverse("order-list-create")).data["count"], 0)
        self.assertEqual(self.client.get(reverse("ticket-list")).data["count"], 0)

    def test_expired_reservation_returns_409_on_payment_endpoint(self) -> None:
        self.client.force_authenticate(user=self.attendee_a)
        order_res = self.client.post(
            reverse("order-list-create"),
            {"event_id": self.event.id, "quantity": 1, "idempotency_key": "exp-api"},
            format="json",
        )
        order_id = order_res.data["id"]
        Order.objects.filter(pk=order_id).update(
            expires_at=timezone.now() - timedelta(minutes=1)
        )

        pay_res = self.client.post(
            reverse("order-pay", args=[order_id]),
            {"outcome": "SUCCEED"},
            format="json",
        )
        self.assertEqual(pay_res.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(pay_res.data["code"], "RESERVATION_EXPIRED")

    def test_failed_payment_does_not_send_qr_delivery_email(self) -> None:
        self.client.force_authenticate(user=self.attendee_a)
        order_res = self.client.post(
            reverse("order-list-create"),
            {"event_id": self.event.id, "quantity": 1, "idempotency_key": "fail-mail"},
            format="json",
        )
        order_id = order_res.data["id"]
        mail.outbox.clear()

        fail_res = self.client.post(
            reverse("order-pay", args=[order_id]),
            {"outcome": "FAIL"},
            format="json",
        )
        self.assertEqual(fail_res.status_code, status.HTTP_200_OK)
        self.assertFalse(fail_res.data["succeeded"])
        self.assertIsNone(fail_res.data["email_delivery"])
        self.assertEqual(len(mail.outbox), 0)
