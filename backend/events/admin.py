"""Django admin configuration for Event and EventStaff."""

from django.contrib import admin

from events.models import Event, EventStaff


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "organizer",
        "category",
        "city",
        "starts_at",
        "ticket_price",
        "quantity",
        "status",
        "is_featured",
    )
    list_filter = ("status", "category", "city", "is_featured")
    search_fields = ("title", "venue", "city", "organizer__email")
    readonly_fields = ("created_at", "updated_at")


@admin.register(EventStaff)
class EventStaffAdmin(admin.ModelAdmin):
    list_display = ("event", "user", "assigned_at")
    list_filter = ("assigned_at",)
    search_fields = ("event__title", "user__email", "user__full_name")
