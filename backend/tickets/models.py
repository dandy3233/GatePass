"""Single-use event ticket model with unique human-readable code."""

from django.conf import settings
from django.db import models
from django.db.models import Q


class Ticket(models.Model):
    """Individual issued ticket tied to one order, event, and attendee."""

    class Status(models.TextChoices):
        VALID = "VALID", "Valid"
        USED = "USED", "Used"

    order = models.ForeignKey(
        "orders.Order",
        on_delete=models.PROTECT,
        related_name="tickets",
    )
    event = models.ForeignKey(
        "events.Event",
        on_delete=models.PROTECT,
        related_name="tickets",
    )
    attendee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="tickets",
    )
    code = models.CharField(max_length=24, unique=True, db_index=True)
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.VALID,
        db_index=True,
    )
    used_at = models.DateTimeField(null=True, blank=True)
    used_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="checked_in_tickets",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "id"]
        indexes = [
            models.Index(fields=["event", "status"], name="ticket_event_status_idx"),
            models.Index(fields=["attendee", "-created_at"], name="ticket_attendee_idx"),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(status="VALID") | Q(used_at__isnull=False),
                name="ticket_used_requires_timestamp",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.code} ({self.status})"
