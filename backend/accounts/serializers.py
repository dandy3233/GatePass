"""Serializers for authentication and user representation."""

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from accounts.models import User


class UserSerializer(serializers.ModelSerializer):
    """Public representation of an authenticated user."""

    class Meta:
        model = User
        fields = ("id", "email", "full_name", "role", "is_active", "created_at")
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    """Registration payload strictly scoped to attendee accounts."""

    email = serializers.EmailField(max_length=255)
    full_name = serializers.CharField(max_length=150, min_length=2)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("An account with this email already exists.")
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
    """Login credentials payload."""

    email = serializers.EmailField(max_length=255)
    password = serializers.CharField(write_only=True)

    def validate_email(self, value: str) -> str:
        return value.strip().lower()
