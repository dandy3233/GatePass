"""Organizer-only event management, statistics, and door staff assignment views."""

from decimal import Decimal

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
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
    DoorStaffOptionSerializer,
    EventCategorySerializer,
    EventCategoryWriteSerializer,
    EventStaffSerializer,
    OrganizerEventSerializer,
    OrganizerEventTicketSerializer,
    OrganizerEventWriteSerializer,
)
from orders.models import Order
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


def _parse_sale_meta(idempotency_key: str) -> tuple[str, str, int | None]:
    """Extract (channel, payment_method, staff_id) from order idempotency key."""
    if idempotency_key.startswith("door-"):
        parts = idempotency_key.split("-", 3)
        if len(parts) >= 4:
            staff_id = int(parts[1]) if parts[1].isdigit() else None
            method = parts[2].upper()
            return "DOOR", method, staff_id
        return "DOOR", "CASH", None
    return "ONLINE", "SIMULATED", None


class OrganizerSalesListView(APIView):
    """Sales & Orders ledger strictly scoped to the authenticated organizer's events."""

    permission_classes = [IsOrganizer]

    def get(self, request: Request) -> Response:
        now = timezone.now()
        base_qs = (
            Order.objects.filter(event__organizer=request.user)
            .select_related("event", "attendee")
            .prefetch_related("tickets")
            .order_by("-created_at", "-id")
        )

        all_orders = list(base_qs)
        staff_ids: set[int] = set()
        for o in all_orders:
            _, _, sid = _parse_sale_meta(o.idempotency_key)
            if sid is not None:
                staff_ids.add(sid)
        staff_map = (
            {
                u.id: u.full_name
                for u in User.objects.filter(id__in=staff_ids).only("id", "full_name")
            }
            if staff_ids
            else {}
        )

        total_revenue = Decimal("0.00")
        online_revenue = Decimal("0.00")
        door_revenue = Decimal("0.00")
        success_count = 0
        door_orders_count = 0
        online_orders_count = 0
        total_tickets_issued = 0
        pending_count = 0

        serialized_all = []
        for o in all_orders:
            channel, payment_method, staff_id = _parse_sale_meta(o.idempotency_key)
            is_expired = (
                o.payment_status == Order.PaymentStatus.PENDING and o.expires_at <= now
            )
            effective_status = (
                Order.PaymentStatus.EXPIRED if is_expired else o.payment_status
            )

            tickets_list = list(o.tickets.all())
            if o.payment_status == Order.PaymentStatus.SUCCESS:
                success_count += 1
                total_revenue += o.total_amount
                total_tickets_issued += len(tickets_list)
                if channel == "DOOR":
                    door_revenue += o.total_amount
                    door_orders_count += 1
                else:
                    online_revenue += o.total_amount
                    online_orders_count += 1
            elif effective_status == Order.PaymentStatus.PENDING:
                pending_count += 1

            serialized_all.append(
                {
                    "id": o.id,
                    "event_id": o.event_id,
                    "event_title": o.event.title,
                    "event_venue": o.event.venue,
                    "attendee_name": o.attendee.full_name,
                    "attendee_email": o.attendee.email,
                    "attendee_phone": o.attendee.phone_number,
                    "quantity": o.quantity,
                    "total_amount": f"{o.total_amount:.2f}",
                    "payment_status": o.payment_status,
                    "effective_status": effective_status,
                    "channel": channel,
                    "payment_method": payment_method,
                    "sold_by_name": staff_map.get(staff_id) if staff_id else None,
                    "ticket_codes": [t.code for t in tickets_list],
                    "checked_in_count": sum(
                        1 for t in tickets_list if t.status == Ticket.Status.USED
                    ),
                    "created_at": o.created_at,
                }
            )

        filtered = serialized_all
        status_param = (request.query_params.get("status") or "").strip().upper()
        if status_param:
            filtered = [row for row in filtered if row["effective_status"] == status_param]

        channel_param = (request.query_params.get("channel") or "").strip().upper()
        if channel_param in {"ONLINE", "DOOR"}:
            filtered = [row for row in filtered if row["channel"] == channel_param]

        event_param = (request.query_params.get("event_id") or "").strip()
        if event_param.isdigit():
            target_event_id = int(event_param)
            filtered = [row for row in filtered if row["event_id"] == target_event_id]

        q = (request.query_params.get("q") or "").strip().lower()
        if q:
            filtered = [
                row
                for row in filtered
                if q in row["event_title"].lower()
                or q in row["attendee_name"].lower()
                or q in row["attendee_email"].lower()
                or q in (row["attendee_phone"] or "").lower()
                or q in (row["sold_by_name"] or "").lower()
                or any(q in code.lower() for code in row["ticket_codes"])
            ]

        events_options = list(
            Event.objects.filter(organizer=request.user)
            .values("id", "title")
            .order_by("title")
        )

        return Response(
            {
                "summary": {
                    "total_revenue": f"{total_revenue:.2f}",
                    "online_revenue": f"{online_revenue:.2f}",
                    "door_revenue": f"{door_revenue:.2f}",
                    "total_orders": len(all_orders),
                    "successful_orders": success_count,
                    "door_orders": door_orders_count,
                    "online_orders": online_orders_count,
                    "pending_orders": pending_count,
                    "total_tickets_issued": total_tickets_issued,
                },
                "events": events_options,
                "results": filtered,
            },
            status=status.HTTP_200_OK,
        )
