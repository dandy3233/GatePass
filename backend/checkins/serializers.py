"""Serializers for door staff assigned events, check-in submissions, and logs."""

from rest_framework import serializers

from checkins.models import CheckInLog
from events.models import Event


class StaffAssignedEventSerializer(serializers.ModelSerializer):
    """Event view tailored for door staff showing check-in progress."""

    tickets_sold = serializers.SerializerMethodField()
    checked_in_count = serializers.SerializerMethodField()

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
            "tickets_sold",
            "checked_in_count",
        )
        read_only_fields = fields

    def get_tickets_sold(self, obj: Event) -> int:
        return int(getattr(obj, "tickets_sold", 0))

    def get_checked_in_count(self, obj: Event) -> int:
        return int(getattr(obj, "checked_in_count", 0))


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
