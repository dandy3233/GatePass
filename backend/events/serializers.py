"""Serializers for public event discovery and organizer event management."""

from decimal import Decimal

from rest_framework import serializers

from accounts.models import User
from events.models import Event, EventStaff
from events.services import get_event_capacity_stats
from tickets.models import Ticket


def _read_stat(obj: Event, attr: str):
    if hasattr(obj, attr):
        return getattr(obj, attr)
    stats = get_event_capacity_stats(obj)
    return getattr(stats, attr)


class PublicEventSerializer(serializers.ModelSerializer):
    """Public event catalog serializer excluding private organizer revenue/logs."""

    organizer_name = serializers.CharField(source="organizer.full_name", read_only=True)
    category_label = serializers.CharField(source="get_category_display", read_only=True)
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

    category_label = serializers.CharField(source="get_category_display", read_only=True)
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
    category = serializers.ChoiceField(choices=Event.Category.choices, default=Event.Category.TECH)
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
