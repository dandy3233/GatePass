"""Audit log model recording every admission and refusal check-in attempt."""

from django.conf import settings
from django.db import models


class CheckInLog(models.Model):
    """Immutable audit record of every ticket scan or manual check-in attempt."""

    class Result(models.TextChoices):
        ADMIT = "ADMIT", "Admit"
        REFUSED = "REFUSED", "Refused"

    class Reason(models.TextChoices):
        NONE = "", "None"
        UNKNOWN_CODE = "UNKNOWN_CODE", "Unknown code"
        WRONG_EVENT = "WRONG_EVENT", "Wrong event"
        ALREADY_USED = "ALREADY_USED", "Already used"
        UNAUTHORIZED_STAFF = "UNAUTHORIZED_STAFF", "Unauthorized staff"

    event = models.ForeignKey(
        "events.Event",
        on_delete=models.PROTECT,
        related_name="checkin_logs",
    )
    staff = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="checkin_logs",
    )
    ticket = models.ForeignKey(
        "tickets.Ticket",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="checkin_logs",
    )
    submitted_code = models.CharField(max_length=64, db_index=True)
    result = models.CharField(
        max_length=16,
        choices=Result.choices,
        db_index=True,
    )
    reason = models.CharField(
        max_length=32,
        choices=Reason.choices,
        blank=True,
        default=Reason.NONE,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["event", "-created_at"], name="checkin_event_created_idx"),
        ]

    def __str__(self) -> str:
        return f"{self.result} [{self.submitted_code}] @ {self.event.title}"
