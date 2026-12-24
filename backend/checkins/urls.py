"""URL routes for door staff check-in operations."""

from django.urls import path

from checkins.views import (
    StaffAssignedEventListView,
    StaffCheckInView,
    StaffEventCheckInLogsView,
)

urlpatterns = [
    path("events/", StaffAssignedEventListView.as_view(), name="staff-event-list"),
    path("events/<int:pk>/logs/", StaffEventCheckInLogsView.as_view(), name="staff-event-logs"),
    path("check-in/", StaffCheckInView.as_view(), name="staff-check-in"),
]
