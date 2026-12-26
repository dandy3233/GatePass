"""Organizer-only event management, statistics, and door staff assignment views."""

from decimal import Decimal

from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import User
from accounts.permissions import IsEventOrganizer, IsOrganizer
from checkins.models import CheckInLog
from events.models import Event, EventCategory, EventStaff
from events.querysets import annotate_event_stats
from events.serializers import (
    AssignDoorStaffSerializer,
    DoorStaffCreateSerializer,
    DoorStaffManageSerializer,
    DoorStaffOptionSerializer,
    DoorStaffUpdateSerializer,
    EventCategorySerializer,
    EventCategoryWriteSerializer,
    EventStaffSerializer,
    OrganizerEventSerializer,
    OrganizerEventTicketSerializer,
    OrganizerEventWriteSerializer,
)
from tickets.models import Ticket
from events.services import (
    assign_door_staff,
    create_event,
    get_event_capacity_stats,
    publish_event,
    update_event,
)


class OrganizerEventListCreateView(generics.ListCreateAPIView):
    """List organizer's own events or create a new event."""

    permission_classes = [IsOrganizer]
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    search_fields = ["title", "venue", "city"]
    ordering_fields = ["starts_at", "created_at", "status"]
    ordering = ["-created_at"]

    def get_queryset(self):
        qs = annotate_event_stats(Event.objects.filter(organizer=self.request.user))
        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param.strip().upper())
        return qs

    def get_serializer_class(self):
        if self.request.method == "POST":
            return OrganizerEventWriteSerializer
        return OrganizerEventSerializer

    def create(self, request: Request, *args, **kwargs) -> Response:
        serializer = OrganizerEventWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = create_event(organizer=request.user, data=serializer.validated_data)
        refreshed = annotate_event_stats(Event.objects.filter(pk=event.pk)).first()
        return Response(
            OrganizerEventSerializer(refreshed, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class OrganizerDashboardOverviewView(APIView):
    """Return aggregate statistics across all events owned by the organizer."""

    permission_classes = [IsOrganizer]

    def get(self, request: Request) -> Response:
        events = list(annotate_event_stats(Event.objects.filter(organizer=request.user)))
        total_events = len(events)
        published_events = sum(1 for e in events if e.status == Event.Status.PUBLISHED)
        draft_events = sum(1 for e in events if e.status == Event.Status.DRAFT)
        tickets_sold = sum(int(e.tickets_sold) for e in events)
        active_reserved = sum(int(e.active_reserved) for e in events)
        available_tickets = sum(
            max(0, e.quantity - int(e.tickets_sold) - int(e.active_reserved))
            for e in events
        )
        total_check_ins = sum(int(e.checked_in_count) for e in events)
        total_revenue = sum((Decimal(e.revenue) for e in events), Decimal("0.00"))

        return Response(
            {
                "total_events": total_events,
                "published_events": published_events,
                "draft_events": draft_events,
                "tickets_sold": tickets_sold,
                "active_reserved": active_reserved,
                "available_tickets": available_tickets,
                "total_check_ins": total_check_ins,
                "simulated_revenue": f"{total_revenue:.2f}",
            },
            status=status.HTTP_200_OK,
        )


class OrganizerEventDetailUpdateView(APIView):
    """Retrieve or update an organizer's own event."""

    permission_classes = [IsOrganizer, IsEventOrganizer]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def _get_owned_event(self, request: Request, pk: int) -> Event:
        event = get_object_or_404(
            annotate_event_stats(Event.objects.all()),
            pk=pk,
        )
        self.check_object_permissions(request, event)
        return event

    def get(self, request: Request, pk: int) -> Response:
        event = self._get_owned_event(request, pk)
        return Response(
            OrganizerEventSerializer(event, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )

    def patch(self, request: Request, pk: int) -> Response:
        event = self._get_owned_event(request, pk)
        serializer = OrganizerEventWriteSerializer(
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)

        # Validate combined start/end times when only one boundary is patched
        merged_starts = serializer.validated_data.get("starts_at", event.starts_at)
        merged_ends = serializer.validated_data.get("ends_at", event.ends_at)
        if merged_ends <= merged_starts:
            return Response(
                {
                    "code": "VALIDATION_ERROR",
                    "detail": "End time must be after start time.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        updated = update_event(
            organizer=request.user,
            event_id=event.id,
            data=serializer.validated_data,
        )
        refreshed = annotate_event_stats(Event.objects.filter(pk=updated.pk)).first()
        return Response(
            OrganizerEventSerializer(refreshed, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class OrganizerEventPublishView(APIView):
    """Publish a draft event owned by the organizer."""

    permission_classes = [IsOrganizer, IsEventOrganizer]

    def post(self, request: Request, pk: int) -> Response:
        event = get_object_or_404(Event, pk=pk)
        self.check_object_permissions(request, event)

        published = publish_event(organizer=request.user, event_id=event.id)
        refreshed = annotate_event_stats(Event.objects.filter(pk=published.pk)).first()
        return Response(
            OrganizerEventSerializer(refreshed, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class OrganizerEventStatisticsView(APIView):
    """Return detailed capacity, revenue, check-in, and recent log statistics."""

    permission_classes = [IsOrganizer, IsEventOrganizer]

    def get(self, request: Request, pk: int) -> Response:
        event = get_object_or_404(Event, pk=pk)
        self.check_object_permissions(request, event)

        stats = get_event_capacity_stats(event)
        logs_qs = CheckInLog.objects.filter(event=event).select_related(
            "staff", "ticket__attendee"
        )
        total_attempts = logs_qs.count()
        refused_attempts = logs_qs.filter(result=CheckInLog.Result.REFUSED).count()
        recent_logs = [
            {
                "id": log.id,
                "submitted_code": log.submitted_code,
                "result": log.result,
                "reason": log.reason,
                "staff_name": log.staff.full_name,
                "attendee_name": log.ticket.attendee.full_name if log.ticket else None,
                "created_at": log.created_at,
            }
            for log in logs_qs[:15]
        ]

        return Response(
            {
                "event_id": event.id,
                "event_title": event.title,
                "status": event.status,
                "total_quantity": stats.total_quantity,
                "tickets_sold": stats.tickets_sold,
                "active_reserved": stats.active_reserved,
                "available_tickets": stats.available_tickets,
                "checked_in_count": stats.checked_in_count,
                "revenue": f"{stats.revenue:.2f}",
                "total_scan_attempts": total_attempts,
                "refused_attempts": refused_attempts,
                "recent_checkins": recent_logs,
            },
            status=status.HTTP_200_OK,
        )


class OrganizerEventStaffView(APIView):
    """List or assign DOOR_STAFF members for an organizer's event."""

    permission_classes = [IsOrganizer, IsEventOrganizer]

    def get(self, request: Request, pk: int) -> Response:
        event = get_object_or_404(Event, pk=pk)
        self.check_object_permissions(request, event)
        assignments = EventStaff.objects.filter(event=event).select_related("user")
        return Response(
            EventStaffSerializer(assignments, many=True).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request: Request, pk: int) -> Response:
        event = get_object_or_404(Event, pk=pk)
        self.check_object_permissions(request, event)

        serializer = AssignDoorStaffSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        assignment, created = assign_door_staff(
            organizer=request.user,
            event_id=event.id,
            staff_user_id=serializer.validated_data.get("user_id"),
            staff_email=serializer.validated_data.get("email"),
        )
        return Response(
            {
                "assignment": EventStaffSerializer(assignment).data,
                "created": created,
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class OrganizerCategoryListCreateView(APIView):
    """List or create configurable event categories."""

    permission_classes = [IsOrganizer]

    def get(self, request: Request) -> Response:
        categories = EventCategory.objects.all().order_by("name", "id")
        return Response(
            EventCategorySerializer(categories, many=True).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request: Request) -> Response:
        serializer = EventCategoryWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = EventCategory.objects.create(
            slug=serializer.validated_data["slug"],
            name=serializer.validated_data["name"],
        )
        return Response(
            EventCategorySerializer(category).data,
            status=status.HTTP_201_CREATED,
        )


class OrganizerCategoryDeleteView(APIView):
    """Delete an unused event category."""

    permission_classes = [IsOrganizer]

    def delete(self, request: Request, pk: int) -> Response:
        category = get_object_or_404(EventCategory, pk=pk)
        in_use = Event.objects.filter(category=category.slug).count()
        if in_use > 0:
            return Response(
                {
                    "code": "CATEGORY_IN_USE",
                    "detail": f'Cannot delete "{category.name}" because {in_use} event(s) still use it.',
                },
                status=status.HTTP_409_CONFLICT,
            )
        category.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizerEventStaffDetailView(APIView):
    """Remove a door staff assignment from an organizer's event."""

    permission_classes = [IsOrganizer, IsEventOrganizer]

    def delete(self, request: Request, pk: int, staff_id: int) -> Response:
        event = get_object_or_404(Event, pk=pk)
        self.check_object_permissions(request, event)

        assignment = get_object_or_404(EventStaff, event=event, user_id=staff_id)
        assignment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizerDoorStaffDirectoryView(generics.ListAPIView):
    """List active DOOR_STAFF users so organizers can select staff to assign."""

    permission_classes = [IsOrganizer]
    serializer_class = DoorStaffOptionSerializer
    pagination_class = None

    def get_queryset(self):
        return User.objects.filter(
            role=User.Role.DOOR_STAFF,
            is_active=True,
        ).order_by("full_name", "email")


class OrganizerDoorStaffListCreateView(APIView):
    """List all DOOR_STAFF users (active & suspended) or create a new one."""

    permission_classes = [IsOrganizer]

    def get(self, request: Request) -> Response:
        qs = User.objects.filter(role=User.Role.DOOR_STAFF).order_by("-created_at", "id")

        status_param = (request.query_params.get("status") or "").strip().lower()
        if status_param == "active":
            qs = qs.filter(is_active=True)
        elif status_param == "suspended":
            qs = qs.filter(is_active=False)

        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(
                Q(full_name__icontains=q)
                | Q(email__icontains=q)
                | Q(phone_number__icontains=q)
            )

        return Response(
            DoorStaffManageSerializer(qs, many=True).data,
            status=status.HTTP_200_OK,
        )

    def post(self, request: Request) -> Response:
        serializer = DoorStaffCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        staff = User.objects.create_user(
            email=serializer.validated_data["email"],
            full_name=serializer.validated_data["full_name"],
            password=serializer.validated_data["password"],
            phone_number=serializer.validated_data.get("phone_number"),
            role=User.Role.DOOR_STAFF,
            is_active=serializer.validated_data.get("is_active", True),
        )
        return Response(
            DoorStaffManageSerializer(staff).data,
            status=status.HTTP_201_CREATED,
        )


class OrganizerDoorStaffManageDetailView(APIView):
    """Update, suspend/activate, or safely delete a DOOR_STAFF user."""

    permission_classes = [IsOrganizer]

    def patch(self, request: Request, pk: int) -> Response:
        staff = get_object_or_404(User, pk=pk, role=User.Role.DOOR_STAFF)
        serializer = DoorStaffUpdateSerializer(
            data=request.data,
            partial=True,
            context={"staff": staff},
        )
        serializer.is_valid(raise_exception=True)

        updated_fields: list[str] = []
        for field in ("full_name", "email", "phone_number", "is_active"):
            if field in serializer.validated_data:
                setattr(staff, field, serializer.validated_data[field])
                updated_fields.append(field)

        new_password = serializer.validated_data.get("password")
        if new_password:
            staff.set_password(new_password)
            updated_fields.append("password")

        if updated_fields:
            updated_fields.append("updated_at")
            staff.save(update_fields=updated_fields)

        return Response(
            DoorStaffManageSerializer(staff).data,
            status=status.HTTP_200_OK,
        )

    def delete(self, request: Request, pk: int) -> Response:
        staff = get_object_or_404(User, pk=pk, role=User.Role.DOOR_STAFF)

        has_logs = CheckInLog.objects.filter(staff=staff).exists()
        has_checked_tickets = Ticket.objects.filter(used_by=staff).exists()
        if has_logs or has_checked_tickets:
            return Response(
                {
                    "code": "STAFF_HAS_CHECKIN_HISTORY",
                    "detail": (
                        f'Cannot permanently delete "{staff.full_name}" because they have '
                        "check-in audit records. Suspend the account instead to revoke access."
                    ),
                },
                status=status.HTTP_409_CONFLICT,
            )

        staff.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizerEventTicketsView(generics.ListAPIView):
    """List sold tickets and check-in statuses for an organizer's own event."""

    permission_classes = [IsOrganizer, IsEventOrganizer]
    serializer_class = OrganizerEventTicketSerializer

    def get_queryset(self):
        event = get_object_or_404(Event, pk=self.kwargs["pk"])
        self.check_object_permissions(self.request, event)

        qs = (
            Ticket.objects.filter(event=event)
            .select_related("attendee", "used_by", "order")
            .order_by("-created_at", "id")
        )
        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param.strip().upper())

        q = self.request.query_params.get("q")
        if q:
            term = q.strip()
            qs = qs.filter(
                Q(code__icontains=term)
                | Q(attendee__full_name__icontains=term)
                | Q(attendee__email__icontains=term)
            )
        return qs
