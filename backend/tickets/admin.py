"""Admin registration for Ticket model."""

from django.contrib import admin

from tickets.models import Ticket


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ("code", "event", "attendee", "status", "used_at", "used_by", "created_at")
    list_filter = ("status", "created_at")
    search_fields = ("code", "attendee__email", "event__title")
    readonly_fields = ("code", "created_at")
