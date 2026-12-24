"""URL routes for attendee orders and simulated payment."""

from django.urls import path

from orders.views import OrderDetailView, OrderListCreateView, OrderPayView

urlpatterns = [
    path("", OrderListCreateView.as_view(), name="order-list-create"),
    path("<int:pk>/", OrderDetailView.as_view(), name="order-detail"),
    path("<int:pk>/pay/", OrderPayView.as_view(), name="order-pay"),
]
