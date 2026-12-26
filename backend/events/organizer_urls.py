"""URL routes for organizer event management."""

from django.urls import path

from accounts.user_admin_views import (
    OrganizerUserDetailView,
    OrganizerUserListCreateView,
    OrganizerUserToggleStatusView,
)
from events.organizer_views import (
    OrganizerCategoryDeleteView,
    OrganizerCategoryListCreateView,
    OrganizerDashboardOverviewView,
    OrganizerDoorStaffDirectoryView,
    OrganizerEventDetailUpdateView,
    OrganizerEventListCreateView,
    OrganizerEventPublishView,
    OrganizerEventStaffDetailView,
    OrganizerEventStaffView,
    OrganizerEventStatisticsView,
    OrganizerEventTicketsView,
    OrganizerSalesListView,
)

urlpatterns = [
    path("overview/", OrganizerDashboardOverviewView.as_view(), name="organizer-overview"),
    path("sales/", OrganizerSalesListView.as_view(), name="organizer-sales"),
    path("categories/", OrganizerCategoryListCreateView.as_view(), name="organizer-category-list"),
    path(
        "categories/<int:pk>/",
        OrganizerCategoryDeleteView.as_view(),
        name="organizer-category-delete",
    ),
    path("door-staff/", OrganizerDoorStaffDirectoryView.as_view(), name="organizer-door-staff"),
    path("users/", OrganizerUserListCreateView.as_view(), name="organizer-user-list"),
    path("users/<int:pk>/", OrganizerUserDetailView.as_view(), name="organizer-user-detail"),
    path(
        "users/<int:pk>/toggle-status/",
        OrganizerUserToggleStatusView.as_view(),
        name="organizer-user-toggle-status",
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
