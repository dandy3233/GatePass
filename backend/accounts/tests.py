"""Tests for custom User model, session authentication, CSRF, and role permissions."""

from types import SimpleNamespace
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient, APIRequestFactory, APITestCase

from accounts.models import User
from accounts.permissions import (
    IsAttendee,
    IsAttendeeOwner,
    IsDoorStaff,
    IsEventOrganizer,
    IsOrganizer,
)


class AuthenticationAndRoleTests(APITestCase):
    """Verify registration, login, logout, CSRF enforcement, and privilege isolation."""

    def setUp(self) -> None:
        self.register_url = reverse("auth-register")
        self.login_url = reverse("auth-login")
        self.logout_url = reverse("auth-logout")
        self.me_url = reverse("auth-me")
        self.csrf_url = reverse("auth-csrf")

        self.organizer = User.objects.create_user(
            email="org@gatepass.et",
            full_name="Hanna Organizer",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.staff = User.objects.create_user(
            email="door@gatepass.et",
            full_name="Yonas Staff",
            password="StrongPassword123!",
            role=User.Role.DOOR_STAFF,
        )

    def test_public_registration_creates_attendee_and_logs_in(self) -> None:
        res = self.client.post(
            self.register_url,
            {
                "email": "  NewUser@GatePass.ET ",
                "full_name": "Meron Tadesse",
                "password": "StrongPassword123!",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["user"]["email"], "newuser@gatepass.et")
        self.assertEqual(res.data["user"]["role"], User.Role.ATTENDEE)

        me_res = self.client.get(self.me_url)
        self.assertEqual(me_res.status_code, status.HTTP_200_OK)
        self.assertEqual(me_res.data["user"]["email"], "newuser@gatepass.et")

    def test_public_registration_blocks_privilege_escalation(self) -> None:
        for attempted_role in [User.Role.ORGANIZER, User.Role.DOOR_STAFF, "ADMIN"]:
            res = self.client.post(
                self.register_url,
                {
                    "email": f"escalate_{attempted_role.lower()}@gatepass.et",
                    "full_name": "Bad Actor",
                    "password": "StrongPassword123!",
                    "role": attempted_role,
                },
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertFalse(
                User.objects.filter(
                    email=f"escalate_{attempted_role.lower()}@gatepass.et"
                ).exists()
            )

    def test_unauthenticated_me_returns_401(self) -> None:
        res = self.client.get(self.me_url)
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_logout_and_csrf_enforced_for_session_clients(self) -> None:
        csrf_client = APIClient(enforce_csrf_checks=True)
        csrf_res = csrf_client.get(self.csrf_url)
        self.assertEqual(csrf_res.status_code, status.HTTP_200_OK)
        csrf_token = csrf_res.cookies["csrftoken"].value

        login_res = csrf_client.post(
            self.login_url,
            {"email": "ORG@GATEPASS.ET", "password": "StrongPassword123!"},
            format="json",
            HTTP_X_CSRFTOKEN=csrf_token,
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertEqual(login_res.data["user"]["role"], User.Role.ORGANIZER)

        # Missing CSRF token on session-authenticated POST must be rejected (403)
        logout_no_csrf = csrf_client.post(self.logout_url)
        self.assertEqual(logout_no_csrf.status_code, status.HTTP_403_FORBIDDEN)

        # Rotate token after login by reading the updated csrftoken cookie
        updated_csrf = csrf_client.cookies["csrftoken"].value
        logout_ok = csrf_client.post(
            self.logout_url,
            HTTP_X_CSRFTOKEN=updated_csrf,
        )
        self.assertEqual(logout_ok.status_code, status.HTTP_200_OK)

        after_logout = csrf_client.get(self.me_url)
        self.assertEqual(after_logout.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_invalid_login_returns_401(self) -> None:
        res = self.client.post(
            self.login_url,
            {"email": "org@gatepass.et", "password": "WrongPassword!"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(res.data["code"], "INVALID_CREDENTIALS")

    def test_role_and_object_permissions(self) -> None:
        factory = APIRequestFactory()
        attendee = User.objects.create_user(
            email="buyer@gatepass.et",
            full_name="Blen Buyer",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        other_organizer = User.objects.create_user(
            email="org2@gatepass.et",
            full_name="Other Org",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )

        req_org = factory.get("/")
        req_org.user = self.organizer
        req_att = factory.get("/")
        req_att.user = attendee
        req_staff = factory.get("/")
        req_staff.user = self.staff

        self.assertTrue(IsOrganizer().has_permission(req_org, None))
        self.assertFalse(IsOrganizer().has_permission(req_att, None))
        self.assertFalse(IsOrganizer().has_permission(req_staff, None))

        self.assertTrue(IsAttendee().has_permission(req_att, None))
        self.assertFalse(IsAttendee().has_permission(req_org, None))

        self.assertTrue(IsDoorStaff().has_permission(req_staff, None))
        self.assertFalse(IsDoorStaff().has_permission(req_att, None))

        owned_event = SimpleNamespace(organizer_id=self.organizer.id)
        other_event = SimpleNamespace(organizer_id=other_organizer.id)
        self.assertTrue(IsEventOrganizer().has_object_permission(req_org, None, owned_event))
        self.assertFalse(IsEventOrganizer().has_object_permission(req_org, None, other_event))

        owned_order = SimpleNamespace(attendee_id=attendee.id)
        self.assertTrue(IsAttendeeOwner().has_object_permission(req_att, None, owned_order))
        self.assertFalse(IsAttendeeOwner().has_object_permission(req_org, None, owned_order))
