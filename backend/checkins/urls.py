"""URL routes for door staff check-in operations."""

from django.urls import path

from checkins.views import (
    StaffAssignedEventListView,
    StaffCheckInView,
    StaffEventCheckInLogsView,
    StaffWalkUpSaleView,
)

urlpatterns = [
    path("events/", StaffAssignedEventListView.as_view(), name="staff-event-list"),
    path("events/<int:pk>/logs/", StaffEventCheckInLogsView.as_view(), name="staff-event-logs"),
    path("events/<int:pk>/sell/", StaffWalkUpSaleView.as_view(), name="staff-event-sell"),
    path("check-in/", StaffCheckInView.as_view(), name="staff-check-in"),
]
