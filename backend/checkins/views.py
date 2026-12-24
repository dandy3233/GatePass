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
)
from checkins.services import process_check_in
from events.models import Event, EventStaff
from events.querysets import annotate_event_stats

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
