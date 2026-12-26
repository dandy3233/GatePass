"""Authorization and CRUD tests for organizer user management endpoints."""

from datetime import timedelta
from decimal import Decimal

from django.core import mail
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import User
from accounts.services import authenticate_user
from events.models import Event


class OrganizerUserAdminApiTests(APITestCase):
    """Verify strict IsOrganizer guards and full CRUD/suspend/welcome-email behavior."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="admin-org@gatepass.et",
            full_name="Admin Organizer",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.door_staff = User.objects.create_user(
            email="gate-staff@gatepass.et",
            full_name="Gate Staff",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
            phone_number="+251911000301",
        )
        self.attendee = User.objects.create_user(
            email="buyer-att@gatepass.et",
            full_name="Buyer Attendee",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )

    def test_non_organizers_cannot_access_user_management_endpoints(self) -> None:
        list_url = reverse("organizer-user-list")
        detail_url = reverse("organizer-user-detail", args=[self.door_staff.id])
        toggle_url = reverse("organizer-user-toggle-status", args=[self.door_staff.id])

        # Unauthenticated -> 401
        self.assertEqual(self.client.get(list_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.post(list_url, {}).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.patch(detail_url, {}).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.post(toggle_url).status_code, status.HTTP_401_UNAUTHORIZED)

        # Attendee and Door Staff -> 403
        for user in (self.attendee, self.door_staff):
            self.client.force_authenticate(user=user)
            self.assertEqual(self.client.get(list_url).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.post(list_url, {}).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.patch(detail_url, {}).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.delete(detail_url).status_code, status.HTTP_403_FORBIDDEN)
            self.assertEqual(self.client.post(toggle_url).status_code, status.HTTP_403_FORBIDDEN)

    def test_create_filter_update_and_welcome_email_with_login_link(self) -> None:
        self.client.force_authenticate(user=self.organizer)
        mail.outbox.clear()

        create_res = self.client.post(
            reverse("organizer-user-list"),
            {
                "full_name": "Dawit Scanner",
                "email": "dawit.scanner@gatepass.et",
                "phone_number": "0922334455",
                "role": User.Role.DOOR_STAFF,
                "password": "TempPassword123!",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        created_user = create_res.data["user"]
        self.assertEqual(created_user["phone_number"], "+251922334455")
        self.assertEqual(created_user["role"], User.Role.DOOR_STAFF)
        self.assertTrue(create_res.data["email_delivery"]["sent"])

        # Welcome email contains login URL and role
        self.assertEqual(len(mail.outbox), 1)
        sent = mail.outbox[0]
        self.assertEqual(sent.to, ["dawit.scanner@gatepass.et"])
        self.assertIn("/login", sent.body)
        self.assertIn("Door Staff", sent.body)

        # Filter by role & search query
        list_res = self.client.get(
            reverse("organizer-user-list"),
            {"role": "DOOR_STAFF", "q": "dawit"},
        )
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_res.data["results"]), 1)
        self.assertEqual(list_res.data["counts"]["door_staff"], 2)

        # Edit user details
        patch_res = self.client.patch(
            reverse("organizer-user-detail", args=[created_user["id"]]),
            {"full_name": "Dawit Updated", "phone_number": "0933445566"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["user"]["full_name"], "Dawit Updated")
        self.assertEqual(patch_res.data["user"]["phone_number"], "+251933445566")

    def test_suspend_blocks_authentication_and_self_protection(self) -> None:
        self.client.force_authenticate(user=self.organizer)

        # Cannot suspend, demote, or delete self
        self_toggle = self.client.post(
            reverse("organizer-user-toggle-status", args=[self.organizer.id])
        )
        self.assertEqual(self_toggle.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self_toggle.data["code"], "CANNOT_SUSPEND_SELF")

        self_demote = self.client.patch(
            reverse("organizer-user-detail", args=[self.organizer.id]),
            {"role": User.Role.ATTENDEE},
            format="json",
        )
        self.assertEqual(self_demote.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self_demote.data["code"], "CANNOT_CHANGE_OWN_ROLE")

        self_delete = self.client.delete(
            reverse("organizer-user-detail", args=[self.organizer.id])
        )
        self.assertEqual(self_delete.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self_delete.data["code"], "CANNOT_DELETE_SELF")

        # Suspend door staff -> cannot authenticate
        suspend_res = self.client.post(
            reverse("organizer-user-toggle-status", args=[self.door_staff.id])
        )
        self.assertEqual(suspend_res.status_code, status.HTTP_200_OK)
        self.assertFalse(suspend_res.data["user"]["is_active"])
        self.assertIsNone(
            authenticate_user(
                None,
                identifier=self.door_staff.email,
                password="StrongPassword123!",
            )
        )

        # Suspended filter lists them
        susp_list = self.client.get(
            reverse("organizer-user-list"),
            {"status": "suspended"},
        )
        self.assertEqual(susp_list.status_code, status.HTTP_200_OK)
        self.assertEqual([u["id"] for u in susp_list.data["results"]], [self.door_staff.id])

        # Reactivate door staff -> can authenticate again
        reactivate_res = self.client.post(
            reverse("organizer-user-toggle-status", args=[self.door_staff.id])
        )
        self.assertEqual(reactivate_res.status_code, status.HTTP_200_OK)
        self.assertTrue(reactivate_res.data["user"]["is_active"])
        self.assertIsNotNone(
            authenticate_user(
                None,
                identifier=self.door_staff.email,
                password="StrongPassword123!",
            )
        )

    def test_delete_unused_user_succeeds_and_protected_user_returns_409(self) -> None:
        other_org = User.objects.create_user(
            email="protected-org@gatepass.et",
            full_name="Protected Org",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        starts = timezone.now() + timedelta(days=5)
        Event.objects.create(
            organizer=other_org,
            title="Protected Event",
            description="Has foreign key to organizer.",
            venue="Bole Hall",
            starts_at=starts,
            ends_at=starts + timedelta(hours=2),
            ticket_price=Decimal("200.00"),
            quantity=10,
            status=Event.Status.DRAFT,
        )

        self.client.force_authenticate(user=self.organizer)

        # Protected user -> 409 Conflict
        blocked = self.client.delete(
            reverse("organizer-user-detail", args=[other_org.id])
        )
        self.assertEqual(blocked.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(blocked.data["code"], "USER_HAS_RECORDS")

        # Unused user -> 200 OK
        deleted = self.client.delete(
            reverse("organizer-user-detail", args=[self.attendee.id])
        )
        self.assertEqual(deleted.status_code, status.HTTP_200_OK)
        self.assertFalse(User.objects.filter(pk=self.attendee.id).exists())
