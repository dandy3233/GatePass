"""Management command to verify GatePass SMTP email delivery and PNG QR generation."""

from email.mime.image import MIMEImage

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.core.mail import EmailMultiAlternatives

from tickets.email_delivery import generate_ticket_qr_png


class Command(BaseCommand):
    help = "Send a test GatePass QR ticket email to verify SMTP configuration."

    def add_arguments(self, parser) -> None:
        parser.add_argument("recipient", type=str, help="Destination email address")

    def handle(self, *args, **options) -> None:
        recipient = options["recipient"].strip()
        if "@" not in recipient:
            raise CommandError("Provide a valid email address.")

        backend = settings.EMAIL_BACKEND
        if "console" in backend.lower():
            raise CommandError(
                "SMTP is not active yet (currently using console backend). "
                "Set EMAIL_HOST_PASSWORD in .env and run: docker-compose up -d backend"
            )

        qr_png = generate_ticket_qr_png("GP-TEST-2026")
        msg = EmailMultiAlternatives(
            subject="GatePass SMTP Test — QR Ticket Delivery",
            body=(
                "Your GatePass SMTP configuration is working!\n"
                "Sample Ticket Number: GP-TEST-2026\n"
            ),
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[recipient],
        )
        msg.attach_alternative(
            "<p>Your GatePass SMTP configuration is working!</p>"
            "<p>Sample Ticket Number: <strong>GP-TEST-2026</strong></p>"
            "<p><img src='cid:test-qr' width='160' height='160'/></p>",
            "text/html",
        )
        inline = MIMEImage(qr_png, _subtype="png")
        inline.add_header("Content-ID", "<test-qr>")
        inline.add_header("Content-Disposition", "inline", filename="GP-TEST-2026.png")
        msg.attach(inline)

        try:
            msg.send(fail_silently=False)
        except Exception as exc:
            raise CommandError(f"SMTP test email failed: {exc}") from exc

        self.stdout.write(
            self.style.SUCCESS(f"Test QR ticket email sent to {recipient} via {settings.EMAIL_HOST}.")
        )
