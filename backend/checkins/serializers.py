"""Serializers for door staff assigned events, check-in submissions, and logs."""

from rest_framework import serializers

from accounts.utils import normalize_phone_number
from checkins.models import CheckInLog
from events.models import Event


class StaffAssignedEventSerializer(serializers.ModelSerializer):
    """Event view tailored for door staff showing check-in progress and walk-up availability."""

    tickets_sold = serializers.SerializerMethodField()
    checked_in_count = serializers.SerializerMethodField()
    active_reserved = serializers.SerializerMethodField()
    available_tickets = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = (
            "id",
            "title",
            "category",
            "venue",
            "city",
            "starts_at",
            "ends_at",
            "status",
            "ticket_price",
            "quantity",
            "tickets_sold",
            "active_reserved",
            "available_tickets",
            "checked_in_count",
        )
        read_only_fields = fields

    def get_tickets_sold(self, obj: Event) -> int:
        return int(getattr(obj, "tickets_sold", 0))

    def get_checked_in_count(self, obj: Event) -> int:
        return int(getattr(obj, "checked_in_count", 0))

    def get_active_reserved(self, obj: Event) -> int:
        return int(getattr(obj, "active_reserved", 0))

    def get_available_tickets(self, obj: Event) -> int:
        sold = self.get_tickets_sold(obj)
        reserved = self.get_active_reserved(obj)
        return max(0, obj.quantity - sold - reserved)


class StaffWalkUpSaleSerializer(serializers.Serializer):
    """Walk-up box-office ticket sale submitted by assigned door staff."""

    full_name = serializers.CharField(max_length=150, min_length=2)
    phone_number = serializers.CharField(max_length=20)
    email = serializers.EmailField(max_length=255, required=False, allow_blank=True)
    quantity = serializers.IntegerField(min_value=1, max_value=10, default=1)
    payment_method = serializers.ChoiceField(
        choices=["CASH", "TELEBIRR", "CBE_BIRR", "MPESA", "AWASH_BANK"],
        default="CASH",
    )

    def validate_full_name(self, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Guest full name must be at least 2 characters.")
        return cleaned

    def validate_phone_number(self, value: str) -> str:
        try:
            return normalize_phone_number(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc)) from exc


class CheckInSubmissionSerializer(serializers.Serializer):
    """QR or manual ticket code validation payload."""

    event_id = serializers.IntegerField(min_value=1)
    code = serializers.CharField(max_length=64, min_length=1)

    def validate_code(self, value: str) -> str:
        cleaned = value.strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Ticket code cannot be empty.")
        return cleaned


class CheckInLogSerializer(serializers.ModelSerializer):
    """Recent gate check-in audit entry."""

    staff_name = serializers.CharField(source="staff.full_name", read_only=True)
    attendee_name = serializers.SerializerMethodField()

    class Meta:
        model = CheckInLog
        fields = (
            "id",
            "submitted_code",
            "result",
            "reason",
            "staff_name",
            "attendee_name",
            "created_at",
        )
        read_only_fields = fields

    def get_attendee_name(self, obj: CheckInLog) -> str | None:
        if obj.ticket and obj.ticket.attendee:
            return obj.ticket.attendee.full_name
        return None
