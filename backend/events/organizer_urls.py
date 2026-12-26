"""URL routes for organizer event management."""

from django.urls import path

from events.organizer_views import (
    OrganizerCategoryDeleteView,
    OrganizerCategoryListCreateView,
    OrganizerDashboardOverviewView,
    OrganizerDoorStaffDirectoryView,
    OrganizerDoorStaffListCreateView,
    OrganizerDoorStaffManageDetailView,
    OrganizerEventDetailUpdateView,
    OrganizerEventListCreateView,
    OrganizerEventPublishView,
    OrganizerEventStaffDetailView,
    OrganizerEventStaffView,
    OrganizerEventStatisticsView,
    OrganizerEventTicketsView,
)

urlpatterns = [
    path("overview/", OrganizerDashboardOverviewView.as_view(), name="organizer-overview"),
    path("categories/", OrganizerCategoryListCreateView.as_view(), name="organizer-category-list"),
    path(
        "categories/<int:pk>/",
        OrganizerCategoryDeleteView.as_view(),
        name="organizer-category-delete",
    ),
    path("door-staff/", OrganizerDoorStaffDirectoryView.as_view(), name="organizer-door-staff"),
    path(
        "door-staff/manage/",
        OrganizerDoorStaffListCreateView.as_view(),
        name="organizer-door-staff-manage",
    ),
    path(
        "door-staff/manage/<int:pk>/",
        OrganizerDoorStaffManageDetailView.as_view(),
        name="organizer-door-staff-manage-detail",
    ),
    path("events/", OrganizerEventListCreateView.as_view(), name="organizer-event-list"),
    path("events/<int:pk>/", OrganizerEventDetailUpdateView.as_view(), name="organizer-event-detail"),
    path("events/<int:pk>/publish/", OrganizerEventPublishView.as_view(), name="organizer-event-publish"),
    path("events/<int:pk>/statistics/", OrganizerEventStatisticsView.as_view(), name="organizer-event-statistics"),
    path("events/<int:pk>/tickets/", OrganizerEventTicketsView.as_view(), name="organizer-event-tickets"),
    path("events/<int:pk>/staff/", OrganizerEventStaffView.as_view(), name="organizer-event-staff"),
    path(
        "events/<int:pk>/staff/<int:staff_id>/",
        OrganizerEventStaffDetailView.as_view(),
        name="organizer-event-staff-delete",
    ),
]
