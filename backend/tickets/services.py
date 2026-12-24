"""Ticket code generation and issuance service."""

import secrets

from django.db import IntegrityError, transaction

from orders.models import Order
from tickets.models import Ticket

# Unambiguous uppercase alphabet (excludes 0, O, 1, I, L) for manual fallback typing
CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
MAX_CODE_GENERATION_ATTEMPTS = 15


def generate_ticket_code() -> str:
    """Generate a cryptographically random, human-readable ticket code."""
    part1 = "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
    part2 = "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
    return f"GP-{part1}-{part2}"


def issue_tickets_for_order(order: Order) -> list[Ticket]:
    """Issue individual unique tickets for a paid order inside an active transaction."""
    issued: list[Ticket] = []
    for _ in range(order.quantity):
        ticket = _create_unique_ticket(order)
        issued.append(ticket)
    return issued


def _create_unique_ticket(order: Order) -> Ticket:
    for _ in range(MAX_CODE_GENERATION_ATTEMPTS):
        code = generate_ticket_code()
        try:
            with transaction.atomic():
                return Ticket.objects.create(
                    order=order,
                    event=order.event,
                    attendee=order.attendee,
                    code=code,
                    status=Ticket.Status.VALID,
                )
        except IntegrityError:
            continue
    raise RuntimeError("Unable to generate a unique ticket code after repeated attempts.")
