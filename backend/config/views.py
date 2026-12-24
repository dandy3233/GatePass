"""Health and system status endpoints for GatePass."""

from django.conf import settings
from django.db import DatabaseError, connections
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthCheckView(APIView):
    """Verify API availability and PostgreSQL database connectivity."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request: Request) -> Response:
        db_status = "connected"
        http_status = status.HTTP_200_OK

        try:
            with connections["default"].cursor() as cursor:
                cursor.execute("SELECT 1;")
                cursor.fetchone()
        except DatabaseError:
            db_status = "unavailable"
            http_status = status.HTTP_503_SERVICE_UNAVAILABLE

        return Response(
            {
                "status": "ok" if db_status == "connected" else "degraded",
                "service": "gatepass-api",
                "database": db_status,
                "timezone": settings.TIME_ZONE,
            },
            status=http_status,
        )
