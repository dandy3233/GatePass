"""Custom DRF SessionAuthentication returning 401 when unauthenticated."""

from rest_framework.authentication import SessionAuthentication
from rest_framework.request import Request


class GatePassSessionAuthentication(SessionAuthentication):
    """Session auth with CSRF enforcement and proper 401 vs 403 distinction."""

    def authenticate_header(self, request: Request) -> str:
        return 'Session realm="gatepass-api"'
