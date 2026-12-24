"""Reusable queryset annotations for live event capacity and revenue."""

from datetime import datetime
from decimal import Decimal

from django.db.models import Count, DecimalField, IntegerField, OuterRef, QuerySet, Subquery, Sum
from django.db.models.functions import Coalesce
from django.utils import timezone

from events.models import Event, EventStaff
from orders.models import Order
from tickets.models import Ticket


def annotate_event_stats(queryset: QuerySet[Event], *, now: datetime | None = None) -> QuerySet[Event]:
    """Annotate Event queryset with accurate sold, reserved, checked-in, and revenue counts."""
    current_time = now or timezone.now()

    sold_subquery = (
        Ticket.objects.filter(event_id=OuterRef("pk"))
        .values("event_id")
        .annotate(cnt=Count("id"))
        .values("cnt")[:1]
    )
    reserved_subquery = (
        Order.objects.filter(
            event_id=OuterRef("pk"),
            payment_status=Order.PaymentStatus.PENDING,
            expires_at__gt=current_time,
        )
        .values("event_id")
        .annotate(total=Sum("quantity"))
        .values("total")[:1]
    )
    checked_in_subquery = (
        Ticket.objects.filter(event_id=OuterRef("pk"), status=Ticket.Status.USED)
        .values("event_id")
        .annotate(cnt=Count("id"))
        .values("cnt")[:1]
    )
    revenue_subquery = (
        Order.objects.filter(
            event_id=OuterRef("pk"),
            payment_status=Order.PaymentStatus.SUCCESS,
        )
        .values("event_id")
        .annotate(total=Sum("total_amount"))
        .values("total")[:1]
    )
    staff_count_subquery = (
        EventStaff.objects.filter(event_id=OuterRef("pk"))
        .values("event_id")
        .annotate(cnt=Count("id"))
        .values("cnt")[:1]
    )

    return queryset.annotate(
        tickets_sold=Coalesce(Subquery(sold_subquery, output_field=IntegerField()), 0),
        active_reserved=Coalesce(Subquery(reserved_subquery, output_field=IntegerField()), 0),
        checked_in_count=Coalesce(Subquery(checked_in_subquery, output_field=IntegerField()), 0),
        revenue=Coalesce(
            Subquery(
                revenue_subquery,
                output_field=DecimalField(max_digits=12, decimal_places=2),
            ),
            Decimal("0.00"),
        ),
        staff_count=Coalesce(Subquery(staff_count_subquery, output_field=IntegerField()), 0),
    )
