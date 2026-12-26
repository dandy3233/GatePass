"""Serializers for public event discovery and organizer event management."""

import re
from decimal import Decimal

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from accounts.models import User
from accounts.utils import normalize_phone_number
from checkins.models import CheckInLog
from events.models import Event, EventCategory, EventStaff
from events.services import get_event_capacity_stats
from tickets.models import Ticket


def resolve_category_label(slug: str) -> str:
    """Resolve a human-readable label for a category slug."""
    cat = EventCategory.objects.filter(slug=slug.upper()).first()
    if cat:
        return cat.name
    fallback = dict(Event.Category.choices).get(slug)
    return fallback or slug.replace("_", " ").title()


class EventCategorySerializer(serializers.ModelSerializer):
    """Public and organizer representation of an event category."""

    event_count = serializers.SerializerMethodField()

    class Meta:
        model = EventCategory
        fields = ("id", "slug", "name", "event_count", "created_at")
        read_only_fields = fields

    def get_event_count(self, obj: EventCategory) -> int:
        if hasattr(obj, "event_count"):
            return int(obj.event_count)
        return Event.objects.filter(category=obj.slug).count()


class EventCategoryWriteSerializer(serializers.Serializer):
    """Validate creation of a new configurable event category."""

    name = serializers.CharField(max_length=80, min_length=2)
    slug = serializers.CharField(max_length=32, required=False, allow_blank=True)

    def validate(self, attrs: dict) -> dict:
        name = attrs["name"].strip()
        raw_slug = (attrs.get("slug") or "").strip()
        if not raw_slug:
            raw_slug = re.sub(r"[^A-Za-z0-9]+", "_", name).strip("_")
        slug = re.sub(r"[^A-Za-z0-9_]+", "", raw_slug).upper()[:32]
        if len(slug) < 2:
            raise serializers.ValidationError(
                {"slug": "Category code must contain at least 2 letters or numbers."}
            )
        if EventCategory.objects.filter(slug=slug).exists():
            raise serializers.ValidationError(
                {"slug": f'Category "{slug}" already exists.'}
            )
        attrs["name"] = name
        attrs["slug"] = slug
        return attrs


def _read_stat(obj: Event, attr: str):
    if hasattr(obj, attr):
        return getattr(obj, attr)
    stats = get_event_capacity_stats(obj)
    return getattr(stats, attr)


class PublicEventSerializer(serializers.ModelSerializer):
    """Public event catalog serializer excluding private organizer revenue/logs."""

    organizer_name = serializers.CharField(source="organizer.full_name", read_only=True)
    category_label = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    tickets_sold = serializers.SerializerMethodField()
    available_tickets = serializers.SerializerMethodField()
    is_sold_out = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = (
            "id",
            "title",
            "description",
            "category",
            "category_label",
            "venue",
            "venue_map_url",
            "city",
            "starts_at",
            "ends_at",
            "cover_image",
            "ticket_price",
            "quantity",
            "tickets_sold",
            "available_tickets",
            "is_sold_out",
            "status",
            "is_featured",
            "organizer_name",
            "created_at",
        )
        read_only_fields = fields

    def get_category_label(self, obj: Event) -> str:
        return resolve_category_label(obj.category)

    def get_cover_image(self, obj: Event) -> str | None:
        return obj.cover_image.url if obj.cover_image else None

    def get_tickets_sold(self, obj: Event) -> int:
        return int(_read_stat(obj, "tickets_sold"))

    def get_available_tickets(self, obj: Event) -> int:
        sold = int(_read_stat(obj, "tickets_sold"))
        reserved = int(_read_stat(obj, "active_reserved"))
        return max(0, obj.quantity - sold - reserved)

    def get_is_sold_out(self, obj: Event) -> bool:
        return self.get_available_tickets(obj) <= 0


class OrganizerEventSerializer(serializers.ModelSerializer):
    """Full organizer event representation including revenue and check-in progress."""

    category_label = serializers.SerializerMethodField()
    cover_image = serializers.SerializerMethodField()
    tickets_sold = serializers.SerializerMethodField()
    active_reserved = serializers.SerializerMethodField()
    available_tickets = serializers.SerializerMethodField()
    checked_in_count = serializers.SerializerMethodField()
    revenue = serializers.SerializerMethodField()
    staff_count = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = (
            "id",
            "title",
            "description",
            "category",
            "category_label",
            "venue",
            "venue_map_url",
            "city",
            "starts_at",
            "ends_at",
            "cover_image",
            "ticket_price",
            "quantity",
            "status",
            "is_featured",
            "tickets_sold",
            "active_reserved",
            "available_tickets",
            "checked_in_count",
            "revenue",
            "staff_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_category_label(self, obj: Event) -> str:
        return resolve_category_label(obj.category)

    def get_cover_image(self, obj: Event) -> str | None:
        return obj.cover_image.url if obj.cover_image else None

    def get_tickets_sold(self, obj: Event) -> int:
        return int(_read_stat(obj, "tickets_sold"))

    def get_active_reserved(self, obj: Event) -> int:
        return int(_read_stat(obj, "active_reserved"))

    def get_available_tickets(self, obj: Event) -> int:
        sold = self.get_tickets_sold(obj)
        reserved = self.get_active_reserved(obj)
        return max(0, obj.quantity - sold - reserved)

    def get_checked_in_count(self, obj: Event) -> int:
        return int(_read_stat(obj, "checked_in_count"))

    def get_revenue(self, obj: Event) -> str:
        val = _read_stat(obj, "revenue")
        return f"{Decimal(val):.2f}"

    def get_staff_count(self, obj: Event) -> int:
        if hasattr(obj, "staff_count"):
            return int(obj.staff_count)
        return obj.staff_assignments.count()


class OrganizerEventWriteSerializer(serializers.Serializer):
    """Input validation for creating and updating organizer events."""

    title = serializers.CharField(max_length=200, min_length=3)
    description = serializers.CharField(min_length=10)
    category = serializers.CharField(max_length=32, default=Event.Category.TECH)
    venue = serializers.CharField(max_length=200, min_length=2)
    venue_map_url = serializers.URLField(
        max_length=500, required=False, allow_blank=True, default=""
    )
    city = serializers.CharField(max_length=100, default="Addis Ababa")
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    cover_image = serializers.ImageField(required=False, allow_null=True)
    ticket_price = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal("0.00"),
    )
    quantity = serializers.IntegerField(min_value=1)
    status = serializers.ChoiceField(
        choices=[Event.Status.DRAFT, Event.Status.PUBLISHED, Event.Status.CANCELLED],
        required=False,
    )
    is_featured = serializers.BooleanField(required=False, default=False)

    def validate_category(self, value: str) -> str:
        slug = value.strip().upper()
        if not EventCategory.objects.filter(slug=slug).exists():
            raise serializers.ValidationError(
                f'Unknown category "{slug}". Add it in Settings first.'
            )
        return slug

    def validate(self, attrs: dict) -> dict:
        starts_at = attrs.get("starts_at")
        ends_at = attrs.get("ends_at")
        if starts_at and ends_at and ends_at <= starts_at:
            raise serializers.ValidationError({"ends_at": "End time must be after start time."})
        return attrs


class EventStaffSerializer(serializers.ModelSerializer):
    """Serialized EventStaff assignment with door staff profile."""

    user_id = serializers.IntegerField(source="user.id", read_only=True)
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)

    class Meta:
        model = EventStaff
        fields = ("id", "user_id", "full_name", "email", "assigned_at")
        read_only_fields = fields


class AssignDoorStaffSerializer(serializers.Serializer):
    """Assign door staff by user_id or email."""

    user_id = serializers.IntegerField(required=False, allow_null=True)
    email = serializers.EmailField(required=False, allow_blank=False)

    def validate(self, attrs: dict) -> dict:
        if not attrs.get("user_id") and not attrs.get("email"):
            raise serializers.ValidationError("Provide either user_id or email of a door staff member.")
        return attrs


class DoorStaffManageSerializer(serializers.ModelSerializer):
    """Full door staff account representation for organizer user management."""

    assigned_events_count = serializers.SerializerMethodField()
    checkins_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id",
            "full_name",
            "email",
            "phone_number",
            "is_active",
            "assigned_events_count",
            "checkins_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_assigned_events_count(self, obj: User) -> int:
        if hasattr(obj, "assigned_events_count"):
            return int(obj.assigned_events_count)
        return EventStaff.objects.filter(user=obj).count()

    def get_checkins_count(self, obj: User) -> int:
        if hasattr(obj, "checkins_count"):
            return int(obj.checkins_count)
        return CheckInLog.objects.filter(staff=obj).count()


class DoorStaffCreateSerializer(serializers.Serializer):
    """Validate creation of a new DOOR_STAFF account."""

    full_name = serializers.CharField(max_length=150, min_length=2)
    email = serializers.EmailField(max_length=255)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=8, max_length=128)
    is_active = serializers.BooleanField(required=False, default=True)

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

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

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value


class DoorStaffUpdateSerializer(serializers.Serializer):
    """Validate editing, password reset, or suspension of a DOOR_STAFF account."""

    full_name = serializers.CharField(max_length=150, min_length=2, required=False)
    email = serializers.EmailField(max_length=255, required=False)
    phone_number = serializers.CharField(max_length=20, required=False, allow_blank=True)
    password = serializers.CharField(
        write_only=True, min_length=8, max_length=128, required=False, allow_blank=True
    )
    is_active = serializers.BooleanField(required=False)

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

    def validate_email(self, value: str) -> str:
        normalized = value.strip().lower()
        staff = self.context.get("staff")
        qs = User.objects.filter(email__iexact=normalized)
        if staff is not None:
            qs = qs.exclude(pk=staff.pk)
        if qs.exists():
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
        staff = self.context.get("staff")
        qs = User.objects.filter(phone_number=normalized)
        if staff is not None:
            qs = qs.exclude(pk=staff.pk)
        if qs.exists():
            raise serializers.ValidationError("An account with this phone number already exists.")
        return normalized

    def validate_password(self, value: str) -> str:
        if not value:
            return ""
        validate_password(value)
        return value


class DoorStaffOptionSerializer(serializers.ModelSerializer):
    """Minimal door staff profile for organizer assignment dropdown."""

    class Meta:
        model = User
        fields = ("id", "full_name", "email")
        read_only_fields = fields


class OrganizerEventTicketSerializer(serializers.ModelSerializer):
    """Sold ticket & check-in attendance row for the event organizer."""

    attendee_name = serializers.CharField(source="attendee.full_name", read_only=True)
    attendee_email = serializers.EmailField(source="attendee.email", read_only=True)
    checked_in_by = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = (
            "id",
            "order_id",
            "code",
            "status",
            "attendee_name",
            "attendee_email",
            "used_at",
            "checked_in_by",
            "created_at",
        )
        read_only_fields = fields

    def get_checked_in_by(self, obj: Ticket) -> str | None:
        if obj.used_by:
            return obj.used_by.full_name
        return None
