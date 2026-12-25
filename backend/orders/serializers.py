"""Serializers for ticket order reservations and simulated payment."""

from django.utils import timezone
from rest_framework import serializers

from events.models import Event
from orders.models import Order
from tickets.models import Ticket


class OrderEventSummarySerializer(serializers.ModelSerializer):
    """Compact event summary nested inside order and ticket responses."""

    cover_image = serializers.SerializerMethodField()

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
            "ticket_price",
            "cover_image",
        )
        read_only_fields = fields

    def get_cover_image(self, obj: Event) -> str | None:
        return obj.cover_image.url if obj.cover_image else None


class IssuedTicketBriefSerializer(serializers.ModelSerializer):
    """Compact ticket summary returned inside paid order responses."""

    class Meta:
        model = Ticket
        fields = ("id", "code", "status", "used_at", "created_at")
        read_only_fields = fields


class OrderSerializer(serializers.ModelSerializer):
    """Serialized attendee order with server-computed expiration flag."""

    event = OrderEventSummarySerializer(read_only=True)
    tickets = IssuedTicketBriefSerializer(many=True, read_only=True)
    is_expired = serializers.SerializerMethodField()
    effective_status = serializers.SerializerMethodField()
    server_time = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = (
            "id",
            "event",
            "quantity",
            "total_amount",
            "payment_status",
            "effective_status",
            "is_expired",
            "idempotency_key",
            "expires_at",
            "server_time",
            "tickets",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields

    def get_is_expired(self, obj: Order) -> bool:
        return obj.payment_status == Order.PaymentStatus.PENDING and obj.expires_at <= timezone.now()

    def get_effective_status(self, obj: Order) -> str:
        if obj.payment_status == Order.PaymentStatus.EXPIRED or self.get_is_expired(obj):
            return Order.PaymentStatus.EXPIRED
        return obj.payment_status

    def get_server_time(self, obj: Order):
        return timezone.now()


class CreateOrderSerializer(serializers.Serializer):
    """Input payload for reserving tickets."""

    event_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=20)
    idempotency_key = serializers.CharField(max_length=128, min_length=1, required=False)
    phone_number = serializers.CharField(max_length=32, required=False, allow_blank=True)


class SimulatedPaymentSerializer(serializers.Serializer):
    """Input payload for simulated payment outcome."""

    outcome = serializers.ChoiceField(choices=["SUCCEED", "FAIL"], default="SUCCEED")
    delivery_email = serializers.EmailField(required=False, allow_blank=True)
