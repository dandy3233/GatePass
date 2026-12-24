"""Admin registration for CheckInLog."""

from django.contrib import admin

from checkins.models import CheckInLog


@admin.register(CheckInLog)
class CheckInLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "event", "staff", "submitted_code", "result", "reason")
    list_filter = ("result", "reason", "created_at")
    search_fields = ("submitted_code", "event__title", "staff__email")
    readonly_fields = ("event", "staff", "ticket", "submitted_code", "result", "reason", "created_at")
