"""Admin registration for Order model."""

from django.contrib import admin

from orders.models import Order


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "attendee",
        "event",
        "quantity",
        "total_amount",
        "payment_status",
        "expires_at",
        "created_at",
    )
    list_filter = ("payment_status", "created_at")
    search_fields = ("attendee__email", "event__title", "idempotency_key")
    readonly_fields = ("created_at", "updated_at")
