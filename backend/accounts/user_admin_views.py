"""Organizer/Admin user management API views (CRUD + suspend/activate by role)."""

from django.contrib.auth.password_validation import validate_password
from django.db.models import ProtectedError, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsOrganizer
from accounts.serializers import UserSerializer
from accounts.utils import normalize_phone_number
from tickets.email_delivery import send_managed_user_welcome_email


class ManagedUserCreateSerializer(serializers.Serializer):
    """Validate creation of a Door Staff, Organizer/Admin, or Attendee user."""

    full_name = serializers.CharField(max_length=150, min_length=2)
    email = serializers.EmailField(max_length=255)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    role = serializers.ChoiceField(
        choices=User.Role.choices,
        default=User.Role.DOOR_STAFF,
    )
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    is_active = serializers.BooleanField(required=False, default=True)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return normalized

    def validate_phone_number(self, value: str) -> str | None:
        cleaned = value.strip()
        if not cleaned:
            return None
        try:
            normalized = normalize_phone_number(cleaned)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc
        if User.objects.filter(phone_number=normalized).exists():
            raise serializers.ValidationError(
                "A user with this phone number already exists."
            )
        return normalized

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value


class ManagedUserUpdateSerializer(serializers.Serializer):
    """Validate updates to an existing user account."""

    full_name = serializers.CharField(max_length=150, min_length=2, required=False)
    email = serializers.EmailField(max_length=255, required=False)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    role = serializers.ChoiceField(choices=User.Role.choices, required=False)
    password = serializers.CharField(
        write_only=True, min_length=8, max_length=128, required=False, allow_blank=True
    )
    is_active = serializers.BooleanField(required=False)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        target = self.context.get("target_user")
        qs = User.objects.filter(email__iexact=normalized)
        if target is not None:
            qs = qs.exclude(pk=target.pk)
        if qs.exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return normalized

    def validate_phone_number(self, value: str) -> str | None:
        cleaned = value.strip()
        if not cleaned:
            return None
        try:
            normalized = normalize_phone_number(cleaned)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc
        target = self.context.get("target_user")
        qs = User.objects.filter(phone_number=normalized)
        if target is not None:
            qs = qs.exclude(pk=target.pk)
        if qs.exists():
            raise serializers.ValidationError(
                "A user with this phone number already exists."
            )
        return normalized

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

    def validate_password(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            return ""
        validate_password(cleaned)
        return cleaned


class ManagedUserSerializer(UserSerializer):
    """User representation for the organizer/admin user management console."""

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ("is_staff", "updated_at")
        read_only_fields = fields


def _compute_user_counts() -> dict[str, int]:
    all_users = User.objects.all()
    return {
        "total": all_users.count(),
        "organizers": all_users.filter(role=User.Role.ORGANIZER).count(),
        "door_staff": all_users.filter(role=User.Role.DOOR_STAFF).count(),
        "attendees": all_users.filter(role=User.Role.ATTENDEE).count(),
        "suspended": all_users.filter(is_active=False).count(),
    }


class OrganizerUserListCreateView(APIView):
    """List users by role/status/search or create a new user account."""

    permission_classes = [IsOrganizer]

    def get(self, request: Request) -> Response:
        qs = User.objects.all().order_by("-created_at")

        role = (request.query_params.get("role") or "").strip().upper()
        if role in {User.Role.ORGANIZER, User.Role.DOOR_STAFF, User.Role.ATTENDEE}:
            qs = qs.filter(role=role)

        status_filter = (request.query_params.get("status") or "").strip().lower()
        if status_filter == "active":
            qs = qs.filter(is_active=True)
        elif status_filter == "suspended":
            qs = qs.filter(is_active=False)

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(full_name__icontains=q)
                | Q(email__icontains=q)
                | Q(phone_number__icontains=q)
            )

        return Response(
            {
                "counts": _compute_user_counts(),
                "results": ManagedUserSerializer(qs, many=True).data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request: Request) -> Response:
        serializer = ManagedUserCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        role = data["role"]
        user = User.objects.create_user(
            email=data["email"],
            phone_number=data.get("phone_number"),
            full_name=data["full_name"],
            password=data["password"],
            role=role,
            is_active=data.get("is_active", True),
            is_staff=(role == User.Role.ORGANIZER),
        )
        login_url = request.build_absolute_uri("/login")
        email_delivery = send_managed_user_welcome_email(
            user=user,
            plain_password=data["password"],
            created_by=request.user,
            login_url=login_url,
        )
        return Response(
            {
                "user": ManagedUserSerializer(user).data,
                "counts": _compute_user_counts(),
                "email_delivery": email_delivery,
            },
            status=status.HTTP_201_CREATED,
        )


class OrganizerUserDetailView(APIView):
    """Retrieve, update, or delete a managed user account."""

    permission_classes = [IsOrganizer]

    def get(self, request: Request, pk: int) -> Response:
        target = get_object_or_404(User, pk=pk)
        return Response(
            {"user": ManagedUserSerializer(target).data},
            status=status.HTTP_200_OK,
        )

    def patch(self, request: Request, pk: int) -> Response:
        target = get_object_or_404(User, pk=pk)
        serializer = ManagedUserUpdateSerializer(
            data=request.data,
            partial=True,
            context={"target_user": target},
        )
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        if target.pk == request.user.pk:
            if data.get("is_active") is False:
                return Response(
                    {
                        "code": "CANNOT_SUSPEND_SELF",
                        "detail": "You cannot suspend your own active account.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if "role" in data and data["role"] != User.Role.ORGANIZER:
                return Response(
                    {
                        "code": "CANNOT_CHANGE_OWN_ROLE",
                        "detail": "You cannot remove your own Organizer/Admin role.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        update_fields: list[str] = []
        for field in ("full_name", "email", "phone_number", "role", "is_active"):
            if field in data:
                setattr(target, field, data[field])
                update_fields.append(field)

        if "role" in data:
            target.is_staff = data["role"] == User.Role.ORGANIZER or target.is_superuser
            update_fields.append("is_staff")

        new_password = data.get("password")
        if new_password:
            target.set_password(new_password)
            update_fields.append("password")

        if update_fields:
            update_fields.append("updated_at")
            target.save(update_fields=update_fields)

        return Response(
            {
                "user": ManagedUserSerializer(target).data,
                "counts": _compute_user_counts(),
            },
            status=status.HTTP_200_OK,
        )

    def delete(self, request: Request, pk: int) -> Response:
        target = get_object_or_404(User, pk=pk)
        if target.pk == request.user.pk:
            return Response(
                {
                    "code": "CANNOT_DELETE_SELF",
                    "detail": "You cannot delete your own active account.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            target.delete()
        except ProtectedError:
            return Response(
                {
                    "code": "USER_HAS_RECORDS",
                    "detail": (
                        f'Cannot permanently delete "{target.full_name}" because they have '
                        "existing events, orders, tickets, or check-in logs. Suspend the account instead."
                    ),
                },
                status=status.HTTP_409_CONFLICT,
            )

        return Response(
            {"detail": "User deleted.", "counts": _compute_user_counts()},
            status=status.HTTP_200_OK,
        )


class OrganizerUserToggleStatusView(APIView):
    """Suspend or re-activate a user account."""

    permission_classes = [IsOrganizer]

    def post(self, request: Request, pk: int) -> Response:
        target = get_object_or_404(User, pk=pk)
        if target.pk == request.user.pk:
            return Response(
                {
                    "code": "CANNOT_SUSPEND_SELF",
                    "detail": "You cannot suspend your own active account.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        target.is_active = not target.is_active
        target.save(update_fields=["is_active", "updated_at"])
        return Response(
            {
                "user": ManagedUserSerializer(target).data,
                "counts": _compute_user_counts(),
                "detail": (
                    f"{target.full_name} has been reactivated."
                    if target.is_active
                    else f"{target.full_name} has been suspended."
                ),
            },
            status=status.HTTP_200_OK,
        )
