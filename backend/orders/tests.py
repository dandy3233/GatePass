"""Business logic and PostgreSQL concurrency tests for reservations and payments."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
import threading

from django.db import connections
from django.test import TestCase, TransactionTestCase
from django.utils import timezone

from accounts.models import User
from config.exceptions import (
    IdempotencyConflictError,
    InsufficientCapacityError,
    InvalidCapacityError,
    OrderAlreadyProcessedError,
    ReservationExpiredError,
)
from events.models import Event
from events.services import get_event_capacity_stats, update_event
from orders.models import Order
from orders.services import create_reservation, process_simulated_payment
from tickets.models import Ticket


class ReservationAndPaymentBusinessLogicTests(TestCase):
    """Verify reservation TTL, capacity math, idempotency, and payment state rules."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="org@gatepass.et",
            full_name="Org User",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        self.attendee1 = User.objects.create_user(
            email="att1@gatepass.et",
            full_name="Attendee One",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        self.attendee2 = User.objects.create_user(
            email="att2@gatepass.et",
            full_name="Attendee Two",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        starts_at = timezone.now() + timedelta(days=3)
        ends_at = starts_at + timedelta(hours=5)
        self.event = Event.objects.create(
            organizer=self.organizer,
            title="Addis Cloud Conference",
            description="Engineering conference",
            venue="Skylight Hotel",
            starts_at=starts_at,
            ends_at=ends_at,
            ticket_price=Decimal("750.00"),
            quantity=5,
            status=Event.Status.PUBLISHED,
        )

    def test_successful_purchase_creates_exact_number_of_unique_tickets(self) -> None:
        res = create_reservation(
            attendee=self.attendee1,
            event_id=self.event.id,
            quantity=3,
            idempotency_key="order-key-1",
        )
        self.assertTrue(res.created)
        self.assertEqual(res.order.payment_status, Order.PaymentStatus.PENDING)
        self.assertEqual(res.order.total_amount, Decimal("2250.00"))

        stats_during_hold = get_event_capacity_stats(self.event)
        self.assertEqual(stats_during_hold.available_tickets, 2)
        self.assertEqual(stats_during_hold.active_reserved, 3)

        pay_res = process_simulated_payment(
            order_id=res.order.id,
            attendee=self.attendee1,
            outcome="SUCCEED",
        )
        self.assertTrue(pay_res.succeeded)
        self.assertEqual(pay_res.order.payment_status, Order.PaymentStatus.SUCCESS)
        self.assertEqual(len(pay_res.tickets), 3)
        self.assertEqual(Ticket.objects.filter(order=res.order).count(), 3)
        self.assertEqual(len({t.code for t in pay_res.tickets}), 3)

        stats_after = get_event_capacity_stats(self.event)
        self.assertEqual(stats_after.tickets_sold, 3)
        self.assertEqual(stats_after.active_reserved, 0)
        self.assertEqual(stats_after.available_tickets, 2)
        self.assertEqual(stats_after.revenue, Decimal("2250.00"))

    def test_failed_payment_creates_no_tickets_and_releases_capacity(self) -> None:
        res = create_reservation(
            attendee=self.attendee1,
            event_id=self.event.id,
            quantity=4,
            idempotency_key="fail-key-1",
        )
        pay_res = process_simulated_payment(
            order_id=res.order.id,
            attendee=self.attendee1,
            outcome="FAIL",
        )
        self.assertFalse(pay_res.succeeded)
        self.assertEqual(pay_res.order.payment_status, Order.PaymentStatus.FAILED)
        self.assertEqual(Ticket.objects.count(), 0)

        stats = get_event_capacity_stats(self.event)
        self.assertEqual(stats.available_tickets, 5)

        # Another attendee can now purchase all 5 tickets
        res2 = create_reservation(
            attendee=self.attendee2,
            event_id=self.event.id,
            quantity=5,
            idempotency_key="att2-buy-5",
        )
        self.assertEqual(res2.order.quantity, 5)

    def test_expired_order_cannot_issue_tickets_and_releases_capacity(self) -> None:
        res = create_reservation(
            attendee=self.attendee1,
            event_id=self.event.id,
            quantity=4,
            idempotency_key="exp-key-1",
        )
        Order.objects.filter(pk=res.order.id).update(
            expires_at=timezone.now() - timedelta(seconds=10)
        )

        # Expired reservation should not block other buyers
        stats = get_event_capacity_stats(self.event)
        self.assertEqual(stats.active_reserved, 0)
        self.assertEqual(stats.available_tickets, 5)

        with self.assertRaises(ReservationExpiredError):
            process_simulated_payment(
                order_id=res.order.id,
                attendee=self.attendee1,
                outcome="SUCCEED",
            )

        res.order.refresh_from_db()
        self.assertEqual(res.order.payment_status, Order.PaymentStatus.EXPIRED)
        self.assertEqual(Ticket.objects.count(), 0)

    def test_purchase_exceeding_available_capacity_is_rejected(self) -> None:
        create_reservation(
            attendee=self.attendee1,
            event_id=self.event.id,
            quantity=3,
            idempotency_key="hold-3",
        )
        with self.assertRaises(InsufficientCapacityError):
            create_reservation(
                attendee=self.attendee2,
                event_id=self.event.id,
                quantity=3,
                idempotency_key="over-3",
            )

    def test_idempotency_returns_same_order_and_rejects_mismatched_reuse(self) -> None:
        first = create_reservation(
            attendee=self.attendee1,
            event_id=self.event.id,
            quantity=2,
            idempotency_key="same-key",
        )
        second = create_reservation(
            attendee=self.attendee1,
            event_id=self.event.id,
            quantity=2,
            idempotency_key="same-key",
        )
        self.assertEqual(first.order.id, second.order.id)
        self.assertFalse(second.created)
        self.assertEqual(get_event_capacity_stats(self.event).available_tickets, 3)

        with self.assertRaises(IdempotencyConflictError):
            create_reservation(
                attendee=self.attendee1,
                event_id=self.event.id,
                quantity=3,
                idempotency_key="same-key",
            )

    def test_repeated_payment_requests_cannot_create_duplicate_tickets(self) -> None:
        res = create_reservation(
            attendee=self.attendee1,
            event_id=self.event.id,
            quantity=2,
            idempotency_key="pay-once",
        )
        process_simulated_payment(
            order_id=res.order.id,
            attendee=self.attendee1,
            outcome="SUCCEED",
        )
        with self.assertRaises(OrderAlreadyProcessedError):
            process_simulated_payment(
                order_id=res.order.id,
                attendee=self.attendee1,
                outcome="SUCCEED",
            )
        self.assertEqual(Ticket.objects.filter(order=res.order).count(), 2)

    def test_organizer_cannot_reduce_capacity_below_sold_plus_active_reservations(self) -> None:
        res1 = create_reservation(
            attendee=self.attendee1,
            event_id=self.event.id,
            quantity=2,
            idempotency_key="sold-2",
        )
        process_simulated_payment(
            order_id=res1.order.id,
            attendee=self.attendee1,
            outcome="SUCCEED",
        )
        # Active reservation of 2 more tickets => committed = 4
        create_reservation(
            attendee=self.attendee2,
            event_id=self.event.id,
            quantity=2,
            idempotency_key="active-2",
        )

        with self.assertRaises(InvalidCapacityError):
            update_event(
                organizer=self.organizer,
                event_id=self.event.id,
                data={"quantity": 3},
            )

        updated = update_event(
            organizer=self.organizer,
            event_id=self.event.id,
            data={"quantity": 4},
        )
        self.assertEqual(updated.quantity, 4)


class ConcurrencyReservationAndPaymentTests(TransactionTestCase):
    """PostgreSQL row-locking concurrency tests using real parallel connections."""

    def setUp(self) -> None:
        self.organizer = User.objects.create_user(
            email="conc-org@gatepass.et",
            full_name="Concurrent Org",
            password="StrongPassword123!",
            role=User.Role.ORGANIZER,
        )
        starts_at = timezone.now() + timedelta(days=5)
        ends_at = starts_at + timedelta(hours=3)
        self.event = Event.objects.create(
            organizer=self.organizer,
            title="High Demand Tech Summit",
            description="Limited seating",
            venue="Bole Arena",
            starts_at=starts_at,
            ends_at=ends_at,
            ticket_price=Decimal("500.00"),
            quantity=5,
            status=Event.Status.PUBLISHED,
        )

    def test_concurrent_buyers_cannot_oversell_event(self) -> None:
        buyer_count = 10
        buyers = [
            User.objects.create_user(
                email=f"buyer{i}@gatepass.et",
                full_name=f"Buyer {i}",
                password="StrongPassword123!",
                role=User.Role.ATTENDEE,
            )
            for i in range(buyer_count)
        ]
        barrier = threading.Barrier(buyer_count)

        def attempt_reserve(idx: int) -> str:
            connections.close_all()
            try:
                barrier.wait(timeout=10)
                create_reservation(
                    attendee=buyers[idx],
                    event_id=self.event.id,
                    quantity=1,
                    idempotency_key=f"concurrent-buyer-{idx}",
                )
                return "RESERVED"
            except InsufficientCapacityError:
                return "SOLD_OUT"
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=buyer_count) as pool:
            results = list(pool.map(attempt_reserve, range(buyer_count)))

        self.assertEqual(results.count("RESERVED"), 5)
        self.assertEqual(results.count("SOLD_OUT"), 5)
        self.assertEqual(Order.objects.filter(event=self.event).count(), 5)
        self.assertEqual(get_event_capacity_stats(self.event).available_tickets, 0)

    def test_concurrent_payments_on_same_order_issue_tickets_only_once(self) -> None:
        buyer = User.objects.create_user(
            email="doublepay@gatepass.et",
            full_name="Double Pay Buyer",
            password="StrongPassword123!",
            role=User.Role.ATTENDEE,
        )
        res = create_reservation(
            attendee=buyer,
            event_id=self.event.id,
            quantity=3,
            idempotency_key="double-pay-order",
        )
        workers = 5
        barrier = threading.Barrier(workers)

        def attempt_pay(_: int) -> str:
            connections.close_all()
            try:
                barrier.wait(timeout=10)
                process_simulated_payment(
                    order_id=res.order.id,
                    attendee=buyer,
                    outcome="SUCCEED",
                )
                return "PAID"
            except OrderAlreadyProcessedError:
                return "ALREADY_PROCESSED"
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=workers) as pool:
            results = list(pool.map(attempt_pay, range(workers)))

        self.assertEqual(results.count("PAID"), 1)
        self.assertEqual(results.count("ALREADY_PROCESSED"), workers - 1)
        self.assertEqual(Ticket.objects.filter(order=res.order).count(), 3)
