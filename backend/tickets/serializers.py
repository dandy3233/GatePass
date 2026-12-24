"""Serializers for attendee digital tickets."""

from rest_framework import serializers

from orders.serializers import OrderEventSummarySerializer
from tickets.models import Ticket


class TicketSerializer(serializers.ModelSerializer):
    """Full digital ticket payload including QR payload and attendee details."""

    event = OrderEventSummarySerializer(read_only=True)
    attendee_name = serializers.CharField(source="attendee.full_name", read_only=True)
    attendee_email = serializers.EmailField(source="attendee.email", read_only=True)
    order_id = serializers.IntegerField(read_only=True)
    qr_payload = serializers.SerializerMethodField()

    class Meta:
        model = Ticket
        fields = (
            "id",
            "order_id",
            "code",
            "qr_payload",
            "status",
            "used_at",
            "created_at",
            "attendee_name",
            "attendee_email",
            "event",
        )
        read_only_fields = fields

    def get_qr_payload(self, obj: Ticket) -> str:
        return obj.code
