"""Event and Door Staff assignment models for GatePass."""

from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q

from accounts.models import User


class EventCategory(models.Model):
    """Organizer-configurable event category."""

    slug = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=80)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name", "id"]
        verbose_name_plural = "event categories"

    def save(self, *args, **kwargs) -> None:
        self.slug = self.slug.strip().upper()
        self.name = self.name.strip()
        super().save(*args, **kwargs)

    def __str__(self) -> str:
        return f"{self.name} ({self.slug})"


class Event(models.Model):
    """Ticketed event managed by an organizer."""

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PUBLISHED = "PUBLISHED", "Published"
        CANCELLED = "CANCELLED", "Cancelled"

    class Category(models.TextChoices):
        TECH = "TECH", "Technology"
        MUSIC = "MUSIC", "Music & Festivals"
        BUSINESS = "BUSINESS", "Business & Networking"
        WORKSHOP = "WORKSHOP", "Creative Workshops"
        EDUCATION = "EDUCATION", "Education & Seminars"
        CULTURE = "CULTURE", "Arts & Culture"

    organizer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="organized_events",
    )
    title = models.CharField(max_length=200)
    description = models.TextField()
    category = models.CharField(
        max_length=32,
        default=Category.TECH,
        db_index=True,
    )
    venue = models.CharField(max_length=200)
    venue_map_url = models.URLField(max_length=500, blank=True, default="")
    city = models.CharField(max_length=100, default="Addis Ababa", db_index=True)
    starts_at = models.DateTimeField(db_index=True)
    ends_at = models.DateTimeField()
    cover_image = models.ImageField(upload_to="event_covers/", null=True, blank=True)
    ticket_price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    quantity = models.PositiveIntegerField()
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
        db_index=True,
    )
    is_featured = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["starts_at", "id"]
        indexes = [
            models.Index(fields=["status", "starts_at"], name="event_status_starts_idx"),
            models.Index(fields=["organizer", "status"], name="event_org_status_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(ticket_price__gte=Decimal("0.00")),
                name="event_ticket_price_non_negative",
            ),
            models.CheckConstraint(
                condition=Q(quantity__gte=1),
                name="event_quantity_positive",
            ),
            models.CheckConstraint(
                condition=Q(ends_at__gt=F("starts_at")),
                name="event_ends_after_starts",
            ),
        ]

    def clean(self) -> None:
        if self.organizer_id and self.organizer.role != User.Role.ORGANIZER:
            raise ValidationError({"organizer": "Event organizer must have the ORGANIZER role."})
        if self.ends_at and self.starts_at and self.ends_at <= self.starts_at:
            raise ValidationError({"ends_at": "End time must be after start time."})
        if self.ticket_price is not None and self.ticket_price < Decimal("0.00"):
            raise ValidationError({"ticket_price": "Ticket price cannot be negative."})
        if self.quantity is not None and self.quantity < 1:
            raise ValidationError({"quantity": "Ticket quantity must be at least 1."})

    def __str__(self) -> str:
        return f"{self.title} ({self.status})"


class EventStaff(models.Model):
    """Assignment linking a DOOR_STAFF user to an event."""

    event = models.ForeignKey(
        Event,
        on_delete=models.CASCADE,
        related_name="staff_assignments",
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="staff_assignments",
    )
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-assigned_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["event", "user"],
                name="unique_event_staff_assignment",
            )
        ]

    def clean(self) -> None:
        if self.user_id and self.user.role != User.Role.DOOR_STAFF:
            raise ValidationError({"user": "Assigned staff member must have the DOOR_STAFF role."})

    def __str__(self) -> str:
        return f"{self.user.email} -> {self.event.title}"
