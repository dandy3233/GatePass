"""Authorization and CRUD tests for configurable event categories."""

from datetime import timedelta
from decimal import Decimal

from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from events.models import Event, EventCategory


class EventCategoryApiTests(APITestCase):
    """Verify public category listing, IsOrganizer mutations, and delete protection."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="cat-org@gatepass.et",
            full_name="Category Org",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.attendee = User.objects.create_user(
            email="cat-att@gatepass.et",
            full_name="Category Attendee",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.staff = User.objects.create_user(
            email="cat-staff@gatepass.et",
            full_name="Category Staff",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )

    def test_public_categories_endpoint_returns_seeded_categories(self) -> None:
        res = self.client.get(reverse("public-category-list"))
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        slugs = {item["slug"] for item in res.data}
        self.assertTrue({"TECH", "MUSIC", "BUSINESS", "WORKSHOP", "EDUCATION", "CULTURE"}.issubset(slugs))

    def test_non_organizers_cannot_create_or_delete_categories(self) -> None:
        cat = EventCategory.objects.create(slug="TEMP_CAT", name="Temporary")
        list_url = reverse("organizer-category-list")
        del_url = reverse("organizer-category-delete", args=[cat.id])

        self.assertEqual(self.client.post(list_url, {"name": "Blocked"}).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.delete(del_url).status_code, status.HTTP_401_UNAUTHORIZED)

        for user in (self.attendee, self.staff):
            self.client.force_authenticate(user=user)
            self.assertEqual(
                self.client.post(list_url, {"name": "Blocked"}, format="json").status_code,
                status.HTTP_403_FORBIDDEN,
            )
            self.assertEqual(self.client.delete(del_url).status_code, status.HTTP_403_FORBIDDEN)

    def test_organizer_can_create_use_and_protect_category_in_use(self) -> None:
        self.client.force_authenticate(user=self.organizer)
        create_res = self.client.post(
            reverse("organizer-category-list"),
            {"name": "Sports & Fitness"},
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        cat_id = create_res.data["id"]
        slug = create_res.data["slug"]
        self.assertEqual(slug, "SPORTS_FITNESS")

        # Duplicate rejected
        dup_res = self.client.post(
            reverse("organizer-category-list"),
            {"name": "Sports & Fitness"},
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # Create event using custom category
        starts = timezone.now() + timedelta(days=4)
        event = Event.objects.create(
            organizer=self.organizer,
            title="Addis Run 2026",
            description="Annual community run.",
            category=slug,
            venue="Meskel Square",
            starts_at=starts,
            ends_at=starts + timedelta(hours=3),
            ticket_price=Decimal("300.00"),
            quantity=100,
            status=Event.Status.PUBLISHED,
        )

        # Public event listing can filter by custom category
        pub_res = self.client.get(reverse("public-event-list"), {"category": slug})
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        self.assertEqual(pub_res.data["count"], 1)
        self.assertEqual(pub_res.data["results"][0]["category_label"], "Sports & Fitness")

        # Deleting category in use returns 409
        blocked = self.client.delete(reverse("organizer-category-delete", args=[cat_id]))
        self.assertEqual(blocked.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(blocked.data["code"], "CATEGORY_IN_USE")

        # After deleting event, deleting category succeeds with 204
        event.delete()
        deleted = self.client.delete(reverse("organizer-category-delete", args=[cat_id]))
        self.assertEqual(deleted.status_code, status.HTTP_204_NO_CONTENT)
