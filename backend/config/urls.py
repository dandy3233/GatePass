"""Root URL configuration for GatePass API."""

from django.contrib import admin
from django.urls import include, path

from config.views import HealthCheckView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", HealthCheckView.as_view(), name="api-health-check"),
    path("api/v1/auth/", include("accounts.urls")),
]
