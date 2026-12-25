"""Custom User model and role definitions for GatePass."""

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models

from accounts.utils import normalize_phone_number


class UserManager(BaseUserManager["User"]):
    """Manager for email-authenticated GatePass users."""

    use_in_migrations = True

    def _create_user(
        self,
        email: str,
        full_name: str,
        password: str | None,
        role: str,
        **extra_fields,
    ) -> "User":
        if not email:
            raise ValueError("An email address is required.")
        if not full_name or not full_name.strip():
            raise ValueError("Full name is required.")

        normalized_email = self.normalize_email(email).strip().lower()
        raw_phone = extra_fields.pop("phone_number", None)
        normalized_phone = (
            normalize_phone_number(raw_phone) if raw_phone and str(raw_phone).strip() else None
        )
        user = self.model(
            email=normalized_email,
            phone_number=normalized_phone,
            full_name=full_name.strip(),
            role=role,
            **extra_fields,
        )
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.full_clean(exclude=["password"])
        user.save(using=self._db)
        return user

    def create_user(
        self,
        email: str,
        full_name: str,
        password: str | None = None,
        role: str = "ATTENDEE",
        **extra_fields,
    ) -> "User":
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, full_name, password, role=role, **extra_fields)

    def create_superuser(
        self,
        email: str,
        full_name: str,
        password: str | None = None,
        **extra_fields,
    ) -> "User":
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)

        if extra_fields.get("is_staff") is not True:
            raise ValueError("Superuser must have is_staff=True.")
        if extra_fields.get("is_superuser") is not True:
            raise ValueError("Superuser must have is_superuser=True.")

        role = extra_fields.pop("role", User.Role.ORGANIZER)
        return self._create_user(email, full_name, password, role=role, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """GatePass platform user with explicit role assignment."""

    class Role(models.TextChoices):
        ORGANIZER = "ORGANIZER", "Organizer"
        ATTENDEE = "ATTENDEE", "Attendee"
        DOOR_STAFF = "DOOR_STAFF", "Door Staff"

    email = models.EmailField(unique=True, max_length=255, db_index=True)
    phone_number = models.CharField(
        max_length=20,
        unique=True,
        null=True,
        blank=True,
        db_index=True,
    )
    full_name = models.CharField(max_length=150)
    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.ATTENDEE,
        db_index=True,
    )
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        ordering = ["-created_at"]

    def save(self, *args, **kwargs) -> None:
        if self.email:
            self.email = self.email.strip().lower()
        if self.phone_number and self.phone_number.strip():
            self.phone_number = normalize_phone_number(self.phone_number)
        else:
            self.phone_number = None
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.full_name} <{self.email}> ({self.role})"
