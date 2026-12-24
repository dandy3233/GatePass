"""Attendee ticket listing and digital ticket retrieval API views."""

from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAttendee, IsAttendeeOwner
from tickets.models import Ticket
from tickets.serializers import TicketSerializer


class AttendeeTicketListView(generics.ListAPIView):
    """List tickets owned by the authenticated attendee."""

    permission_classes = [IsAttendee]
    serializer_class = TicketSerializer

    def get_queryset(self):
        qs = Ticket.objects.filter(attendee=self.request.user).select_related(
            "event", "attendee", "order"
        )
        status_param = self.request.query_params.get("status")
        if status_param:
            qs = qs.filter(status=status_param.strip().upper())

        event_id = self.request.query_params.get("event")
        if event_id and event_id.isdigit():
            qs = qs.filter(event_id=int(event_id))

        return qs


class AttendeeTicketDetailView(APIView):
    """Retrieve a single digital ticket owned by the authenticated attendee."""

    permission_classes = [IsAttendee, IsAttendeeOwner]

    def get(self, request: Request, pk: int) -> Response:
        ticket = get_object_or_404(
            Ticket.objects.select_related("event", "attendee", "order"),
            pk=pk,
        )
        self.check_object_permissions(request, ticket)
        return Response(
            TicketSerializer(ticket, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )
