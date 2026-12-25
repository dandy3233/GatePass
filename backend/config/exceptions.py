"""Shared domain exceptions for GatePass service layer."""

from typing import Any


class DomainError(Exception):
    """Base exception for business-rule violations in service functions."""

    default_code = "DOMAIN_ERROR"
    default_status = 400

    def __init__(
        self,
        detail: str,
        *,
        code: str | None = None,
        http_status: int | None = None,
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(detail)
        self.detail = detail
        self.code = code or self.default_code
        self.http_status = http_status or self.default_status
        self.extra = extra or {}


class NotFoundError(DomainError):
    default_code = "NOT_FOUND"
    default_status = 404


class ForbiddenError(DomainError):
    default_code = "FORBIDDEN"
    default_status = 403


class ConflictError(DomainError):
    default_code = "CONFLICT"
    default_status = 409


class InsufficientCapacityError(ConflictError):
    default_code = "INSUFFICIENT_CAPACITY"


class InvalidCapacityError(ConflictError):
    default_code = "INVALID_CAPACITY"


class EventUnavailableError(ConflictError):
    default_code = "EVENT_UNAVAILABLE"


class ReservationExpiredError(ConflictError):
    default_code = "RESERVATION_EXPIRED"


class OrderAlreadyProcessedError(ConflictError):
    default_code = "ORDER_ALREADY_PROCESSED"


class IdempotencyConflictError(ConflictError):
    default_code = "IDEMPOTENCY_CONFLICT"


class FreePassLimitError(ConflictError):
    default_code = "FREE_PASS_LIMIT_EXCEEDED"


class ValidationDomainError(DomainError):
    default_code = "VALIDATION_ERROR"
    default_status = 400
