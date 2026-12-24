"""REST API authorization, filtering, and organizer workflow tests."""

from datetime import timedelta
from decimal import Decimal

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from checkins.services import process_check_in
from events.models import Event
from orders.services import create_reservation, process_simulated_payment


class EventApiAuthorizationAndWorkflowTests(APITestCase):
    """Verify public event visibility, search/filter, and strict organizer isolation."""

    def setUp(self) -> None:
        self.organizer_a = User.objects.create_user(
            email="orga@gatepass.et",
            full_name="Organizer A",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.organizer_b = User.objects.create_user(
            email="orgb@gatepass.et",
            full_name="Organizer B",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.attendee = User.objects.create_user(
            email="att@gatepass.et",
            full_name="Attendee User",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.staff = User.objects.create_user(
            email="staff@gatepass.et",
            full_name="Door Staff User",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )

        starts = timezone.now() + timedelta(days=7)
        ends = starts + timedelta(hours=5)
        self.pub_event_a = Event.objects.create(
            organizer=self.organizer_a,
            title="Addis DevFest 2026",
            description="Developer conference in Addis Ababa.",
            category=Event.Category.TECH,
            venue="Skylight Hotel",
            city="Addis Ababa",
            starts_at=starts,
            ends_at=ends,
            ticket_price=Decimal("600.00"),
            quantity=100,
            status=Event.Status.PUBLISHED,
            is_featured=True,
        )
        self.draft_event_b = Event.objects.create(
            organizer=self.organizer_b,
            title="Private Draft Gala",
            description="Not yet public.",
            category=Event.Category.BUSINESS,
            venue="Sheraton Addis",
            city="Addis Ababa",
            starts_at=starts,
            ends_at=ends,
            ticket_price=Decimal("1500.00"),
            quantity=50,
            status=Event.Status.DRAFT,
        )

    def test_draft_events_are_not_publicly_visible(self) -> None:
        list_res = self.client.get(reverse("public-event-list"))
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        titles = [item["title"] for item in list_res.data["results"]]
        self.assertIn("Addis DevFest 2026", titles)
        self.assertNotIn("Private Draft Gala", titles)

        draft_detail = self.client.get(
            reverse("public-event-detail", args=[self.draft_event_b.id])
        )
        self.assertEqual(draft_detail.status_code, status.HTTP_404_NOT_FOUND)

    def test_public_event_search_and_category_filtering(self) -> None:
        res_match = self.client.get(
            reverse("public-event-list"),
            {"category": "TECH", "q": "DevFest"},
        )
        self.assertEqual(res_match.status_code, status.HTTP_200_OK)
        self.assertEqual(res_match.data["count"], 1)

        res_miss = self.client.get(
            reverse("public-event-list"),
            {"category": "MUSIC"},
        )
        self.assertEqual(res_miss.status_code, status.HTTP_200_OK)
        self.assertEqual(res_miss.data["count"], 0)

    def test_unauthenticated_users_cannot_access_protected_endpoints(self) -> None:
        protected_urls = [
            reverse("organizer-event-list"),
            reverse("organizer-overview"),
            reverse("order-list-create"),
            reverse("ticket-list"),
            reverse("staff-event-list"),
        ]
        for url in protected_urls:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_attendee_and_staff_cannot_create_or_publish_events(self) -> None:
        payload = {
            "title": "Unauthorized Event",
            "description": "Should be rejected by role permissions.",
            "category": "TECH",
            "venue": "Somewhere",
            "city": "Addis Ababa",
            "starts_at": (timezone.now() + timedelta(days=10)).isoformat(),
            "ends_at": (timezone.now() + timedelta(days=10, hours=3)).isoformat(),
            "ticket_price": "100.00",
            "quantity": 20,
        }
        for user in [self.attendee, self.staff]:
            self.client.force_authenticate(user=user)
            create_res = self.client.post(
                reverse("organizer-event-list"), payload, format="json"
            )
            self.assertEqual(create_res.status_code, status.HTTP_403_FORBIDDEN)
            pub_res = self.client.post(
                reverse("organizer-event-publish", args=[self.pub_event_a.id])
            )
            self.assertEqual(pub_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_organizer_a_cannot_access_organizer_b_private_resources(self) -> None:
        self.client.force_authenticate(user=self.organizer_a)

        detail_res = self.client.get(
            reverse("organizer-event-detail", args=[self.draft_event_b.id])
        )
        self.assertEqual(detail_res.status_code, status.HTTP_403_FORBIDDEN)

        patch_res = self.client.patch(
            reverse("organizer-event-detail", args=[self.draft_event_b.id]),
            {"title": "Hijacked Title"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_403_FORBIDDEN)

        pub_res = self.client.post(
            reverse("organizer-event-publish", args=[self.draft_event_b.id])
        )
        self.assertEqual(pub_res.status_code, status.HTTP_403_FORBIDDEN)

        stats_res = self.client.get(
            reverse("organizer-event-statistics", args=[self.draft_event_b.id])
        )
        self.assertEqual(stats_res.status_code, status.HTTP_403_FORBIDDEN)

        staff_res = self.client.post(
            reverse("organizer-event-staff", args=[self.draft_event_b.id]),
            {"email": self.staff.email},
            format="json",
        )
        self.assertEqual(staff_res.status_code, status.HTTP_403_FORBIDDEN)

    def test_organizer_lifecycle_create_publish_assign_staff_and_stats(self) -> None:
        self.client.force_authenticate(user=self.organizer_a)
        starts = timezone.now() + timedelta(days=12)
        ends = starts + timedelta(hours=6)

        create_res = self.client.post(
            reverse("organizer-event-list"),
            {
                "title": "Ethiopian Fintech Forum",
                "description": "Payments, infrastructure, and engineering leadership.",
                "category": "BUSINESS",
                "venue": "Hilton Addis",
                "city": "Addis Ababa",
                "starts_at": starts.isoformat(),
                "ends_at": ends.isoformat(),
                "ticket_price": "900.00",
                "quantity": 40,
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        event_id = create_res.data["id"]
        self.assertEqual(create_res.data["status"], Event.Status.DRAFT)

        pub_res = self.client.post(reverse("organizer-event-publish", args=[event_id]))
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_res.data["status"], Event.Status.PUBLISHED)

        assign_res = self.client.post(
            reverse("organizer-event-staff", args=[event_id]),
            {"email": self.staff.email},
            format="json",
        )
        self.assertEqual(assign_res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(assign_res.data["created"])

        stats_res = self.client.get(reverse("organizer-event-statistics", args=[event_id]))
        self.assertEqual(stats_res.status_code, status.HTTP_200_OK)
        self.assertEqual(stats_res.data["available_tickets"], 40)

    def test_organizer_can_inspect_sold_tickets_and_checkin_roster_with_isolation(self) -> None:
        res = create_reservation(
            attendee=self.attendee,
            event_id=self.pub_event_a.id,
            quantity=2,
            idempotency_key="org-tickets-view-test",
        )
        tickets = process_simulated_payment(
            order_id=res.order.id,
            attendee=self.attendee,
            outcome="SUCCEED",
        ).tickets

        # Assign staff and check in 1 of the 2 tickets
        self.client.force_authenticate(user=self.organizer_a)
        self.client.post(
            reverse("organizer-event-staff", args=[self.pub_event_a.id]),
            {"email": self.staff.email},
            format="json",
        )
        process_check_in(
            staff=self.staff,
            event_id=self.pub_event_a.id,
            submitted_code=tickets[0].code,
        )

        # Organizer A sees all 2 sold tickets and can filter USED vs VALID
        all_res = self.client.get(
            reverse("organizer-event-tickets", args=[self.pub_event_a.id])
        )
        self.assertEqual(all_res.status_code, status.HTTP_200_OK)
        self.assertEqual(all_res.data["count"], 2)

        used_res = self.client.get(
            reverse("organizer-event-tickets", args=[self.pub_event_a.id]),
            {"status": "USED"},
        )
        self.assertEqual(used_res.status_code, status.HTTP_200_OK)
        self.assertEqual(used_res.data["count"], 1)
        self.assertEqual(used_res.data["results"][0]["code"], tickets[0].code)
        self.assertEqual(used_res.data["results"][0]["checked_in_by"], self.staff.full_name)

        valid_res = self.client.get(
            reverse("organizer-event-tickets", args=[self.pub_event_a.id]),
            {"status": "VALID"},
        )
        self.assertEqual(valid_res.status_code, status.HTTP_200_OK)
        self.assertEqual(valid_res.data["count"], 1)
        self.assertEqual(valid_res.data["results"][0]["code"], tickets[1].code)

        # Other organizer, attendee, and door staff cannot inspect Organizer A's sold ticket roster
        for unauthorized in [self.organizer_b, self.attendee, self.staff]:
            self.client.force_authenticate(user=unauthorized)
            denied = self.client.get(
                reverse("organizer-event-tickets", args=[self.pub_event_a.id])
            )
            self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
