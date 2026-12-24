"""URL routes for attendee tickets."""

from django.urls import path

from tickets.views import AttendeeTicketDetailView, AttendeeTicketListView

urlpatterns = [
    path("", AttendeeTicketListView.as_view(), name="ticket-list"),
    path("<int:pk>/", AttendeeTicketDetailView.as_view(), name="ticket-detail"),
]
