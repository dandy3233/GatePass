"""Tests for single-use ticket code generation."""

from django.test import TestCase

from tickets.services import generate_ticket_code


class TicketCodeGenerationTests(TestCase):
    """Verify random code format and non-predictability."""

    def test_generated_ticket_code_format(self) -> None:
        codes = {generate_ticket_code() for _ in range(100)}
        self.assertEqual(len(codes), 100)
        for code in codes:
            self.assertRegex(code, r"^GP-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$")
