"""Attendee order reservation and simulated payment API views."""

from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAttendee, IsAttendeeOwner
from orders.models import Order
from orders.serializers import (
    CreateOrderSerializer,
    OrderSerializer,
    SimulatedPaymentSerializer,
)
from orders.services import create_reservation, process_simulated_payment


class OrderListCreateView(generics.ListCreateAPIView):
    """List authenticated attendee's orders or reserve tickets for a published event."""

    permission_classes = [IsAttendee]

    def get_queryset(self):
        return (
            Order.objects.filter(attendee=self.request.user)
            .select_related("event")
            .prefetch_related("tickets")
        )

    def get_serializer_class(self):
        if self.request.method == "POST":
            return CreateOrderSerializer
        return OrderSerializer

    def create(self, request: Request, *args, **kwargs) -> Response:
        serializer = CreateOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        idempotency_key = (
            serializer.validated_data.get("idempotency_key")
            or request.headers.get("Idempotency-Key")
            or ""
        ).strip()
        if not idempotency_key:
            return Response(
                {
                    "code": "VALIDATION_ERROR",
                    "detail": "An idempotency_key field or Idempotency-Key header is required.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        result = create_reservation(
            attendee=request.user,
            event_id=serializer.validated_data["event_id"],
            quantity=serializer.validated_data["quantity"],
            idempotency_key=idempotency_key,
        )
        order = (
            Order.objects.select_related("event")
            .prefetch_related("tickets")
            .get(pk=result.order.pk)
        )
        return Response(
            OrderSerializer(order, context={"request": request}).data,
            status=status.HTTP_201_CREATED if result.created else status.HTTP_200_OK,
        )


class OrderDetailView(APIView):
    """Retrieve a single order owned by the authenticated attendee."""

    permission_classes = [IsAttendee, IsAttendeeOwner]

    def get(self, request: Request, pk: int) -> Response:
        order = get_object_or_404(
            Order.objects.select_related("event").prefetch_related("tickets"),
            pk=pk,
        )
        self.check_object_permissions(request, order)
        return Response(
            OrderSerializer(order, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class OrderPayView(APIView):
    """Process simulated payment for a pending, unexpired attendee order."""

    permission_classes = [IsAttendee, IsAttendeeOwner]

    def post(self, request: Request, pk: int) -> Response:
        order = get_object_or_404(Order, pk=pk)
        self.check_object_permissions(request, order)

        serializer = SimulatedPaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        result = process_simulated_payment(
            order_id=order.id,
            attendee=request.user,
            outcome=serializer.validated_data["outcome"],
        )
        refreshed = (
            Order.objects.select_related("event")
            .prefetch_related("tickets")
            .get(pk=result.order.pk)
        )
        return Response(
            {
                "succeeded": result.succeeded,
                "payment_status": refreshed.payment_status,
                "detail": (
                    "Payment confirmed. Your QR-code tickets are ready."
                    if result.succeeded
                    else "Simulated payment was declined. Reserved tickets have been released."
                ),
                "order": OrderSerializer(refreshed, context={"request": request}).data,
            },
            status=status.HTTP_200_OK,
        )
