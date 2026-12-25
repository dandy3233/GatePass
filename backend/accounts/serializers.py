"""Serializers for authentication and user representation."""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from accounts.models import User
from accounts.utils import normalize_phone_number


class UserSerializer(serializers.ModelSerializer):
    """Public representation of an authenticated user."""

    has_password = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "email",
            "phone_number",
            "full_name",
            "role",
            "is_active",
            "has_password",
            "created_at",
        )
        read_only_fields = fields

    def get_has_password(self, obj: User) -> bool:
        return obj.has_usable_password()


class RegisterSerializer(serializers.Serializer):
    """Registration payload strictly scoped to attendee accounts."""

    email = serializers.EmailField(max_length=255)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    full_name = serializers.CharField(max_length=150, min_length=2)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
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
            raise serializers.ValidationError("An account with this phone number already exists.")
        return normalized

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def validate(self, attrs: dict) -> dict:
        if "role" in self.initial_data and self.initial_data.get("role") != User.Role.ATTENDEE:
            raise serializers.ValidationError(
                {"role": "Public registration only supports attendee accounts."}
            )
        return attrs


class LoginSerializer(serializers.Serializer):
    """Login credentials payload supporting email or phone number."""

    identifier = serializers.CharField(max_length=255, required=False, allow_blank=False)
    email = serializers.CharField(max_length=255, required=False, allow_blank=False)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs: dict) -> dict:
        raw = (attrs.get("identifier") or attrs.get("email") or "").strip()
        if not raw:
            raise serializers.ValidationError(
                {"identifier": "Enter your email address or phone number."}
            )
        attrs["identifier"] = raw
        return attrs


class PhoneCheckoutAuthSerializer(serializers.Serializer):
    """One-step attendee contact payload for modal checkout and free pass claiming."""

    full_name = serializers.CharField(max_length=150, min_length=2)
    email = serializers.EmailField(max_length=255, required=False, allow_blank=True)
    phone_number = serializers.CharField(max_length=20)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    def validate_phone_number(self, value: str) -> str:
        try:
            return normalize_phone_number(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class SetPasswordSerializer(serializers.Serializer):
    """Allow passwordless quick-checkout attendees to set a login password."""

    password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value


class ProfileUpdateSerializer(serializers.Serializer):
    """Allow authenticated users to update their display name and phone number."""

    full_name = serializers.CharField(max_length=150, min_length=2, required=False)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

    def validate_phone_number(self, value: str) -> str | None:
        cleaned = value.strip()
        if not cleaned:
            return None
        try:
            normalized = normalize_phone_number(cleaned)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc
        user = self.context.get("user")
        qs = User.objects.filter(phone_number=normalized)
        if user is not None:
            qs = qs.exclude(pk=user.pk)
        if qs.exists():
            raise serializers.ValidationError(
                "This phone number is already linked to another account."
            )
        return normalized


class ChangePasswordSerializer(serializers.Serializer):
    """Change password for an authenticated user who knows their current password."""

    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_new_password(self, value: str) -> str:
        validate_password(value)
        return value
