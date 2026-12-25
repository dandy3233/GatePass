"""Idempotent development-only management command to seed GatePass demo data."""

from datetime import timedelta
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from checkins.services import process_check_in
from events.models import Event, EventStaff
from orders.models import Order
from orders.services import create_reservation, process_simulated_payment
from tickets.models import Ticket

DEMO_PASSWORD = "GatePassDemo2026!"


class Command(BaseCommand):
    help = "Seed realistic Addis Ababa events, users, orders, tickets, and check-ins (development only)."

    def handle(self, *args, **options) -> None:
        if settings.ENVIRONMENT == "production" or not settings.DEBUG:
            raise CommandError(
                "seed_demo is restricted to development environments "
                "(DJANGO_ENVIRONMENT=development, DEBUG=True) and cannot run in production."
            )

        with transaction.atomic():
            users = self._ensure_users()
            events = self._ensure_events(users)
            self._ensure_staff_assignments(events, users)
            self._ensure_orders_and_checkins(events, users)

        self.stdout.write(
            self.style.SUCCESS(
                "GatePass demo data seeded successfully (idempotent). "
                f"Events={Event.objects.count()}, Orders={Order.objects.count()}, "
                f"Tickets={Ticket.objects.count()}."
            )
        )

    def _ensure_users(self) -> dict[str, User]:
        specs = [
            ("organizer1", "organizer1@gatepass.et", "+251911000101", "Dawit Mekonnen", User.Role.ORGANIZER),
            ("organizer2", "organizer2@gatepass.et", "+251911000102", "Lidya Tesfaye", User.Role.ORGANIZER),
            ("attendee1", "attendee1@gatepass.et", "+251911000201", "Meron Tadesse", User.Role.ATTENDEE),
            ("attendee2", "attendee2@gatepass.et", "+251911000202", "Samuel Bekele", User.Role.ATTENDEE),
            ("staff1", "staff1@gatepass.et", "+251911000301", "Yonas Girma", User.Role.DOOR_STAFF),
            ("staff2", "staff2@gatepass.et", "+251911000302", "Selamawit Kebede", User.Role.DOOR_STAFF),
        ]
        result: dict[str, User] = {}
        for key, email, phone, full_name, role in specs:
            user, created = User.objects.get_or_create(
                email=email,
                defaults={
                    "phone_number": phone,
                    "full_name": full_name,
                    "role": role,
                    "is_active": True,
                },
            )
            if created:
                user.set_password(DEMO_PASSWORD)
                user.save(update_fields=["password"])
            elif not user.phone_number:
                user.phone_number = phone
                user.save(update_fields=["phone_number"])
            result[key] = user
        return result

    def _ensure_events(self, users: dict[str, User]) -> dict[str, Event]:
        local_today = timezone.localtime(timezone.now()).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        specs = [
            {
                "key": "tech_summit",
                "organizer": users["organizer1"],
                "title": "Addis Ababa Tech & Cloud Summit 2026",
                "description": (
                    "Ethiopia's flagship engineering gathering featuring talks on cloud "
                    "architecture, distributed systems, fintech APIs, and production PostgreSQL."
                ),
                "category": Event.Category.TECH,
                "venue": "Millennium Hall",
                "city": "Addis Ababa",
                "starts_at": local_today + timedelta(days=10, hours=9),
                "ends_at": local_today + timedelta(days=10, hours=17),
                "ticket_price": Decimal("750.00"),
                "quantity": 250,
                "status": Event.Status.PUBLISHED,
                "is_featured": True,
            },
            {
                "key": "jazz_night",
                "organizer": users["organizer1"],
                "title": "Ethio-Jazz & Acoustic Live Night",
                "description": (
                    "An evening celebrating contemporary Ethio-jazz ensembles, brass "
                    "arrangements, and acoustic collaborations in Bole."
                ),
                "category": Event.Category.MUSIC,
                "venue": "Ethiopian Skylight Hotel Ballroom",
                "city": "Addis Ababa",
                "starts_at": local_today + timedelta(days=14, hours=19),
                "ends_at": local_today + timedelta(days=14, hours=23),
                "ticket_price": Decimal("1200.00"),
                "quantity": 180,
                "status": Event.Status.PUBLISHED,
                "is_featured": True,
            },
            {
                "key": "fintech_mixer",
                "organizer": users["organizer2"],
                "title": "East Africa Fintech & Founders Mixer",
                "description": (
                    "Curated executive networking for startup founders, product leaders, "
                    "angel investors, and digital payments architects."
                ),
                "category": Event.Category.BUSINESS,
                "venue": "Hyatt Regency Addis Ababa",
                "city": "Addis Ababa",
                "starts_at": local_today + timedelta(days=18, hours=17),
                "ends_at": local_today + timedelta(days=18, hours=21),
                "ticket_price": Decimal("950.00"),
                "quantity": 120,
                "status": Event.Status.PUBLISHED,
                "is_featured": True,
            },
            {
                "key": "ux_workshop_soldout",
                "organizer": users["organizer1"],
                "title": "Product Design & UX Systems Intensive",
                "description": (
                    "Hands-on full-day workshop covering accessible design systems, user "
                    "research, and rapid prototyping for mobile-first products."
                ),
                "category": Event.Category.WORKSHOP,
                "venue": "IceAddis Innovation Hub",
                "city": "Addis Ababa",
                "starts_at": local_today + timedelta(days=6, hours=9),
                "ends_at": local_today + timedelta(days=6, hours=16),
                "ticket_price": Decimal("450.00"),
                "quantity": 4,
                "status": Event.Status.PUBLISHED,
                "is_featured": False,
            },
            {
                "key": "ai_seminar",
                "organizer": users["organizer2"],
                "title": "AI & Data Engineering Career Seminar",
                "description": (
                    "Open educational seminar exploring applied machine learning, data "
                    "pipelines, and software engineering career pathways in Ethiopia."
                ),
                "category": Event.Category.EDUCATION,
                "venue": "AAU Nelson Mandela Hall",
                "city": "Addis Ababa",
                "starts_at": local_today + timedelta(days=21, hours=14),
                "ends_at": local_today + timedelta(days=21, hours=18),
                "ticket_price": Decimal("0.00"),
                "quantity": 300,
                "status": Event.Status.PUBLISHED,
                "is_featured": False,
            },
            {
                "key": "art_showcase",
                "organizer": users["organizer2"],
                "title": "Addis Contemporary Art & Photography Showcase",
                "description": (
                    "Curated gallery exhibition showcasing emerging Ethiopian visual artists, "
                    "architectural photography, and live artist conversations."
                ),
                "category": Event.Category.CULTURE,
                "venue": "Zoma Museum Pavilion",
                "city": "Addis Ababa",
                "starts_at": local_today + timedelta(days=25, hours=10),
                "ends_at": local_today + timedelta(days=25, hours=18),
                "ticket_price": Decimal("350.00"),
                "quantity": 90,
                "status": Event.Status.PUBLISHED,
                "is_featured": False,
            },
            {
                "key": "draft_security",
                "organizer": users["organizer1"],
                "title": "Addis Cybersecurity & DevSecOps Forum",
                "description": (
                    "Draft schedule for application security, OWASP defensive architecture, "
                    "and incident response sessions."
                ),
                "category": Event.Category.TECH,
                "venue": "Sheraton Addis",
                "city": "Addis Ababa",
                "starts_at": local_today + timedelta(days=32, hours=9),
                "ends_at": local_today + timedelta(days=32, hours=17),
                "ticket_price": Decimal("850.00"),
                "quantity": 150,
                "status": Event.Status.DRAFT,
                "is_featured": False,
            },
            {
                "key": "draft_festival",
                "organizer": users["organizer2"],
                "title": "Addis Acoustic Heritage Festival",
                "description": (
                    "Upcoming seasonal outdoor cultural festival currently finalizing "
                    "stage lineup and vendor capacity."
                ),
                "category": Event.Category.MUSIC,
                "venue": "Friendship Park Amphitheater",
                "city": "Addis Ababa",
                "starts_at": local_today + timedelta(days=40, hours=15),
                "ends_at": local_today + timedelta(days=40, hours=22),
                "ticket_price": Decimal("600.00"),
                "quantity": 400,
                "status": Event.Status.DRAFT,
                "is_featured": False,
            },
        ]

        posters_dir = Path(__file__).resolve().parents[2] / "seed_posters"
        events: dict[str, Event] = {}
        for spec in specs:
            key = spec.pop("key")
            organizer = spec.pop("organizer")
            title = spec.pop("title")
            event, _ = Event.objects.get_or_create(
                organizer=organizer,
                title=title,
                defaults=spec,
            )
            poster_path = posters_dir / f"{key}.jpg"
            if not event.cover_image and poster_path.is_file():
                event.cover_image.save(
                    f"seed_{key}.jpg",
                    ContentFile(poster_path.read_bytes()),
                    save=True,
                )
            events[key] = event
        return events

    def _ensure_staff_assignments(
        self, events: dict[str, Event], users: dict[str, User]
    ) -> None:
        pairs = [
            (events["tech_summit"], users["staff1"]),
            (events["tech_summit"], users["staff2"]),
            (events["jazz_night"], users["staff1"]),
            (events["ux_workshop_soldout"], users["staff1"]),
            (events["fintech_mixer"], users["staff2"]),
            (events["ai_seminar"], users["staff2"]),
        ]
        for event, staff_user in pairs:
            EventStaff.objects.get_or_create(event=event, user=staff_user)

    def _ensure_orders_and_checkins(
        self, events: dict[str, Event], users: dict[str, User]
    ) -> None:
        orders_spec = [
            ("seed-order-tech-att1", users["attendee1"], events["tech_summit"], 2),
            ("seed-order-jazz-att1", users["attendee1"], events["jazz_night"], 1),
            ("seed-order-ux-att1", users["attendee1"], events["ux_workshop_soldout"], 2),
            ("seed-order-ux-att2", users["attendee2"], events["ux_workshop_soldout"], 2),
            ("seed-order-fintech-att2", users["attendee2"], events["fintech_mixer"], 2),
            ("seed-order-ai-att2", users["attendee2"], events["ai_seminar"], 1),
        ]

        for idempotency_key, attendee, event, qty in orders_spec:
            existing = Order.objects.filter(
                attendee=attendee,
                idempotency_key=idempotency_key,
            ).first()
            if existing is None:
                res = create_reservation(
                    attendee=attendee,
                    event_id=event.id,
                    quantity=qty,
                    idempotency_key=idempotency_key,
                )
                process_simulated_payment(
                    order_id=res.order.id,
                    attendee=attendee,
                    outcome="SUCCEED",
                )

        # Ensure at least one checked-in ticket for both organizers' flagship events
        checkin_targets = [
            (users["attendee1"], "seed-order-tech-att1", users["staff1"], events["tech_summit"]),
            (users["attendee2"], "seed-order-fintech-att2", users["staff2"], events["fintech_mixer"]),
        ]
        for attendee, key, staff, event in checkin_targets:
            order = Order.objects.filter(attendee=attendee, idempotency_key=key).first()
            if order is None:
                continue
            has_used = Ticket.objects.filter(order=order, status=Ticket.Status.USED).exists()
            if not has_used:
                first_ticket = (
                    Ticket.objects.filter(order=order, status=Ticket.Status.VALID)
                    .order_by("id")
                    .first()
                )
                if first_ticket is not None:
                    process_check_in(
                        staff=staff,
                        event_id=event.id,
                        submitted_code=first_ticket.code,
                    )
