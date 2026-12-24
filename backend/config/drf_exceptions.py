"""Custom DRF exception handler mapping domain errors to consistent API JSON."""

from rest_framework.response import Response
from rest_framework.views import exception_handler

from config.exceptions import DomainError


def gatepass_exception_handler(exc: Exception, context: dict) -> Response | None:
    """Translate DomainError instances into structured JSON responses."""
    if isinstance(exc, DomainError):
        payload: dict = {
            "code": exc.code,
            "detail": exc.detail,
        }
        if exc.extra:
            payload["extra"] = exc.extra
        return Response(payload, status=exc.http_status)

    response = exception_handler(exc, context)
    if response is not None and isinstance(response.data, dict):
        if "code" not in response.data:
            code_map = {
                400: "VALIDATION_ERROR",
                401: "AUTHENTICATION_REQUIRED",
                403: "PERMISSION_DENIED",
                404: "NOT_FOUND",
                405: "METHOD_NOT_ALLOWED",
            }
            response.data["code"] = code_map.get(response.status_code, "API_ERROR")
    return response
