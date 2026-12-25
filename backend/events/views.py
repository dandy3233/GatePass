"""Public event discovery API views."""

from django.db.models import Q
from django.utils import timezone
from rest_framework import generics
from rest_framework.permissions import AllowAny

from events.models import Event, EventCategory
from events.querysets import annotate_event_stats
from events.serializers import EventCategorySerializer, PublicEventSerializer


class PublicEventListView(generics.ListAPIView):
    """List published events with search, category, city, and featured filtering."""

    permission_classes = [AllowAny]
    serializer_class = PublicEventSerializer
    search_fields = ["title", "description", "venue", "city"]
    ordering_fields = ["starts_at", "ticket_price", "created_at"]
    ordering = ["starts_at"]

    def get_queryset(self):
        qs = (
            Event.objects.filter(status=Event.Status.PUBLISHED)
            .select_related("organizer")
        )
        qs = annotate_event_stats(qs)

        category = self.request.query_params.get("category")
        if category:
            qs = qs.filter(category=category.strip().upper())

        city = self.request.query_params.get("city")
        if city:
            qs = qs.filter(city__iexact=city.strip())

        featured = self.request.query_params.get("featured")
        if featured and featured.lower() == "true":
            qs = qs.filter(is_featured=True)

        upcoming = self.request.query_params.get("upcoming")
        if upcoming and upcoming.lower() == "true":
            qs = qs.filter(ends_at__gt=timezone.now())

        q = self.request.query_params.get("q")
        if q:
            term = q.strip()
            qs = qs.filter(
                Q(title__icontains=term)
                | Q(description__icontains=term)
                | Q(venue__icontains=term)
                | Q(city__icontains=term)
            )
        return qs


class PublicEventDetailView(generics.RetrieveAPIView):
    """Retrieve details for a single published event."""

    permission_classes = [AllowAny]
    serializer_class = PublicEventSerializer

    def get_queryset(self):
        return annotate_event_stats(
            Event.objects.filter(status=Event.Status.PUBLISHED).select_related("organizer")
        )


class PublicCategoryListView(generics.ListAPIView):
    """List all configured event categories."""

    permission_classes = [AllowAny]
    serializer_class = EventCategorySerializer
    pagination_class = None

    def get_queryset(self):
        return EventCategory.objects.all().order_by("name", "id")
