"""Infrastructure smoke tests for GatePass API."""

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase


class HealthCheckTests(APITestCase):
    """Verify health endpoint connects to PostgreSQL and reports expected metadata."""

    def test_health_endpoint_returns_ok_with_connected_database(self) -> None:
        url = reverse("api-health-check")
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["status"], "ok")
        self.assertEqual(response.data["service"], "gatepass-api")
        self.assertEqual(response.data["database"], "connected")
        self.assertEqual(response.data["timezone"], "Africa/Addis_Ababa")
