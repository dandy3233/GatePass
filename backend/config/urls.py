"""Root URL configuration for GatePass API."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

from config.views import HealthCheckView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/health/", HealthCheckView.as_view(), name="api-health-check"),
    path("api/v1/auth/", include("accounts.urls")),
    path("api/v1/events/", include("events.urls")),
    path("api/v1/organizer/", include("events.organizer_urls")),
    path("api/v1/orders/", include("orders.urls")),
    path("api/v1/tickets/", include("tickets.urls")),
    path("api/v1/staff/", include("checkins.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
