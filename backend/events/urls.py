"""URL routes for public event discovery."""

from django.urls import path

from events.views import PublicEventDetailView, PublicEventListView

urlpatterns = [
    path("", PublicEventListView.as_view(), name="public-event-list"),
    path("<int:pk>/", PublicEventDetailView.as_view(), name="public-event-detail"),
]
