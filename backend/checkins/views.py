"""Door staff API views for assigned events and atomic ticket check-in."""

from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsDoorStaff
from checkins.models import CheckInLog
from checkins.serializers import (
    CheckInLogSerializer,
    CheckInSubmissionSerializer,
    StaffAssignedEventSerializer,
    StaffWalkUpSaleSerializer,
)
from checkins.services import process_check_in, process_walk_up_sale
from events.models import Event, EventStaff
from events.querysets import annotate_event_stats
from orders.models import Order
from orders.serializers import OrderSerializer
from tickets.email_delivery import send_ticket_delivery_email

REFUSAL_MESSAGES = {
    CheckInLog.Reason.UNKNOWN_CODE: "Unknown ticket code. No matching ticket found.",
    CheckInLog.Reason.WRONG_EVENT: "Wrong event. This ticket belongs to a different event.",
    CheckInLog.Reason.ALREADY_USED: "Already checked in. This ticket has already been used.",
    CheckInLog.Reason.UNAUTHORIZED_STAFF: "Unauthorized staff member. You are not assigned to this event.",
}


class StaffAssignedEventListView(generics.ListAPIView):
    """List events assigned to the authenticated door staff member."""

    permission_classes = [IsDoorStaff]
    serializer_class = StaffAssignedEventSerializer
    pagination_class = None

    def get_queryset(self):
        return annotate_event_stats(
            Event.objects.filter(staff_assignments__user=self.request.user)
            .distinct()
            .order_by("starts_at")
        )


class StaffCheckInView(APIView):
    """Validate and atomically check in a single-use ticket."""

    permission_classes = [IsDoorStaff]

    def post(self, request: Request) -> Response:
        serializer = CheckInSubmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        result = process_check_in(
            staff=request.user,
            event_id=serializer.validated_data["event_id"],
            submitted_code=serializer.validated_data["code"],
        )

        payload = {
            "admitted": result.admitted,
            "result": result.result,
            "reason": result.reason,
            "message": (
                "Ticket verified. Admit attendee."
                if result.admitted
                else REFUSAL_MESSAGES.get(result.reason, "Admission refused.")
            ),
            "submitted_code": result.submitted_code,
            "ticket_code": result.ticket_code,
            "event_id": result.event_id,
            "event_title": result.event_title,
            "attendee_name": result.attendee_name,
            "attendee_email": result.attendee_email,
            "checked_in_at": result.checked_in_at,
            "previous_used_at": result.previous_used_at,
        }

        if result.reason == CheckInLog.Reason.UNAUTHORIZED_STAFF:
            return Response(payload, status=status.HTTP_403_FORBIDDEN)

        return Response(payload, status=status.HTTP_200_OK)


class StaffEventCheckInLogsView(generics.ListAPIView):
    """List recent check-in logs for an event assigned to the door staff member."""

    permission_classes = [IsDoorStaff]
    serializer_class = CheckInLogSerializer

    def get_queryset(self):
        event = get_object_or_404(Event, pk=self.kwargs["pk"])
        if not EventStaff.objects.filter(event=event, user=self.request.user).exists():
            self.permission_denied(
                self.request,
                message="You are not assigned to this event.",
            )
        return (
            CheckInLog.objects.filter(event=event)
            .select_related("staff", "ticket__attendee")
            .order_by("-created_at")
        )


class StaffWalkUpSaleView(APIView):
    """Sell walk-up tickets at the gate for an assigned event and email QR passes."""

    permission_classes = [IsDoorStaff]

    def post(self, request: Request, pk: int) -> Response:
        serializer = StaffWalkUpSaleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        result = process_walk_up_sale(
            staff=request.user,
            event_id=pk,
            full_name=serializer.validated_data["full_name"],
            phone_number=serializer.validated_data["phone_number"],
            email=serializer.validated_data.get("email") or None,
            quantity=serializer.validated_data["quantity"],
            payment_method=serializer.validated_data["payment_method"],
        )

        refreshed = (
            Order.objects.select_related("event", "event__organizer", "attendee")
            .prefetch_related("tickets")
            .get(pk=result.order.pk)
        )
        email_delivery = send_ticket_delivery_email(
            order=refreshed,
            tickets=result.tickets,
            recipient_email=result.delivery_email,
        )

        return Response(
            {
                "detail": "Walk-up ticket(s) issued successfully.",
                "attendee": {
                    "id": result.attendee.id,
                    "full_name": result.attendee.full_name,
                    "email": result.attendee.email,
                    "phone_number": result.attendee.phone_number,
                },
                "payment_method": serializer.validated_data["payment_method"],
                "email_delivery": email_delivery,
                "order": OrderSerializer(refreshed, context={"request": request}).data,
            },
            status=status.HTTP_201_CREATED,
        )
