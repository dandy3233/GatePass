"""Email delivery service generating QR-code PNGs and ticket numbers for attendees."""

from email.mime.image import MIMEImage
from html import escape
from io import BytesIO
import logging
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
import qrcode

from accounts.models import User
from orders.models import Order
from tickets.models import Ticket

logger = logging.getLogger(__name__)
EAT_TZ = ZoneInfo("Africa/Addis_Ababa")


def is_deliverable_email(email: str | None) -> bool:
    """Return True when email is a real deliverable address (not a synthetic placeholder)."""
    if not email:
        return False
    cleaned = email.strip().lower()
    if "@" not in cleaned:
        return False
    return not cleaned.endswith("@attendee.gatepass.et")


def generate_ticket_qr_png(code: str) -> bytes:
    """Render a PNG QR code image encoding the single-use ticket code."""
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(code)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#1e1b4b", back_color="#ffffff")
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def send_registration_email(*, user: User) -> dict:
    """Send a registration confirmation email to newly registered attendees."""
    if not is_deliverable_email(user.email):
        return {"sent": False, "recipient": None, "reason": "NO_EMAIL"}

    subject = "Welcome to GatePass — Your Account Is Ready"
    phone_line = f"Phone: {user.phone_number}\n" if user.phone_number else ""
    text_body = (
        f"Hello {user.full_name},\n\n"
        f"Your GatePass attendee account has been registered.\n"
        f"Registered Email: {user.email}\n"
        f"{phone_line}\n"
        f"When you purchase or claim tickets, your QR codes and ticket numbers "
        f"will be delivered to this email address.\n\n"
        f"GatePass — Discover Events. Get Tickets. Enter with Confidence.\n"
    )
    html_body = (
        f"<div style='font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;'>"
        f"<h2 style='color:#3730a3;margin:0 0 8px;'>Welcome to GatePass</h2>"
        f"<p>Hello <strong>{escape(user.full_name)}</strong>,</p>"
        f"<p>Your GatePass attendee account is active. Purchased and claimed QR passes "
        f"along with their ticket numbers will be delivered directly to "
        f"<strong>{escape(user.email)}</strong>.</p>"
        + (
            f"<p style='font-size:13px;color:#475569;'>Registered Phone: <strong>{escape(user.phone_number)}</strong></p>"
            if user.phone_number
            else ""
        )
        + f"<hr style='border:none;border-top:1px solid #e2e8f0;margin:20px 0;'/>"
        f"<p style='font-size:12px;color:#64748b;'>GatePass — Discover Events. Get Tickets. Enter with Confidence.</p>"
        f"</div>"
    )

    msg = EmailMultiAlternatives(
        subject=subject,
        body=text_body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[user.email],
    )
    msg.attach_alternative(html_body, "text/html")

    try:
        msg.send(fail_silently=False)
        return {
            "sent": True,
            "recipient": user.email,
            "is_console_backend": "console" in settings.EMAIL_BACKEND.lower(),
        }
    except Exception as exc:
        logger.warning("Failed to send registration email to %s: %s", user.email, exc)
        return {
            "sent": False,
            "recipient": user.email,
            "error": str(exc),
            "is_console_backend": "console" in settings.EMAIL_BACKEND.lower(),
        }


def send_ticket_delivery_email(
    *,
    order: Order,
    tickets: list[Ticket],
    recipient_email: str | None = None,
) -> dict:
    """Email issued ticket numbers and PNG QR codes to the attendee's registered email."""
    target_email = (recipient_email or order.attendee.email or "").strip().lower()
    if not is_deliverable_email(target_email):
        return {
            "sent": False,
            "recipient": None,
            "reason": "NO_DELIVERABLE_EMAIL",
            "is_console_backend": "console" in settings.EMAIL_BACKEND.lower(),
        }

    event = order.event
    starts_eat = event.starts_at.astimezone(EAT_TZ).strftime("%a, %b %d, %Y at %I:%M %p EAT")
    organizer_email = getattr(event.organizer, "email", None)
    reply_to = [organizer_email] if is_deliverable_email(organizer_email) else None

    ticket_lines = "\n".join(
        f"  - Ticket #{idx + 1}: {tkt.code}" for idx, tkt in enumerate(tickets)
    )
    phone_text = f"Phone: {order.attendee.phone_number}\n" if order.attendee.phone_number else ""

    text_body = (
        f"Hello {order.attendee.full_name},\n\n"
        f"Your GatePass ticket delivery for {event.title} is ready.\n\n"
        f"Event: {event.title}\n"
        f"Date & Time: {starts_eat}\n"
        f"Venue: {event.venue}, {event.city}\n"
        f"Order #: {order.id}\n"
        f"Total Paid: ETB {order.total_amount}\n"
        f"{phone_text}\n"
        f"Issued Ticket Numbers:\n{ticket_lines}\n\n"
        f"Your QR code image(s) are attached to this email. Present either the QR code "
        f"or the ticket number at the entrance.\n\n"
        f"GatePass — Discover Events. Get Tickets. Enter with Confidence.\n"
    )

    ticket_cards_html = []
    qr_blobs: list[tuple[Ticket, bytes]] = []
    for idx, tkt in enumerate(tickets):
        png_bytes = generate_ticket_qr_png(tkt.code)
        qr_blobs.append((tkt, png_bytes))
        cid = f"ticket-qr-{tkt.id}"
        ticket_cards_html.append(
            f"<div style='border:1px solid #cbd5e1;border-radius:14px;padding:16px;margin-top:14px;text-align:center;background:#ffffff;'>"
            f"<p style='margin:0 0 8px;font-size:12px;color:#64748b;font-weight:700;'>TICKET #{idx + 1}</p>"
            f"<img src='cid:{cid}' alt='QR Code for {escape(tkt.code)}' width='180' height='180' style='display:block;margin:0 auto;'/>"
            f"<p style='margin:10px 0 2px;font-size:11px;color:#64748b;text-transform:uppercase;'>Ticket Number</p>"
            f"<p style='margin:0;font-family:monospace;font-size:18px;font-weight:800;letter-spacing:2px;color:#0f172a;'>{escape(tkt.code)}</p>"
            f"</div>"
        )

    html_body = (
        f"<div style='font-family:Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a;'>"
        f"<div style='background:#3730a3;color:#ffffff;padding:20px;border-radius:16px;'>"
        f"<p style='margin:0;font-size:11px;font-weight:700;letter-spacing:1.5px;color:#fcd34d;'>GATEPASS TICKET DELIVERY</p>"
        f"<h1 style='margin:6px 0 4px;font-size:20px;'>{escape(event.title)}</h1>"
        f"<p style='margin:0;font-size:13px;color:#e0e7ff;'>{escape(starts_eat)} &middot; {escape(event.venue)}, {escape(event.city)}</p>"
        f"</div>"
        f"<div style='margin-top:16px;font-size:14px;'>"
        f"<p style='margin:0 0 6px;'>Attendee: <strong>{escape(order.attendee.full_name)}</strong></p>"
        + (
            f"<p style='margin:0 0 6px;'>Phone: <strong>{escape(order.attendee.phone_number)}</strong></p>"
            if order.attendee.phone_number
            else ""
        )
        + f"<p style='margin:0;'>Order #{order.id} &middot; Total: <strong>ETB {order.total_amount}</strong></p>"
        f"</div>"
        + "".join(ticket_cards_html)
        + f"<p style='margin-top:18px;font-size:12px;color:#64748b;'>Present the QR code or ticket number above at the event door. Each ticket is valid for one admission only.</p>"
        f"</div>"
    )

    msg = EmailMultiAlternatives(
        subject=f"GatePass Tickets: {event.title}",
        body=text_body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[target_email],
        reply_to=reply_to,
    )
    msg.attach_alternative(html_body, "text/html")

    for tkt, png_bytes in qr_blobs:
        inline_img = MIMEImage(png_bytes, _subtype="png")
        inline_img.add_header("Content-ID", f"<ticket-qr-{tkt.id}>")
        inline_img.add_header("Content-Disposition", "inline", filename=f"{tkt.code}.png")
        msg.attach(inline_img)

        attachment = MIMEImage(png_bytes, _subtype="png")
        attachment.add_header("Content-Disposition", "attachment", filename=f"{tkt.code}.png")
        msg.attach(attachment)

    try:
        msg.send(fail_silently=False)
        return {
            "sent": True,
            "recipient": target_email,
            "from_email": settings.DEFAULT_FROM_EMAIL,
            "is_console_backend": "console" in settings.EMAIL_BACKEND.lower(),
        }
    except Exception as exc:
        logger.warning(
            "Ticket delivery email failed for order %s to %s: %s",
            order.id,
            target_email,
            exc,
        )
        return {
            "sent": False,
            "recipient": target_email,
            "error": str(exc),
            "is_console_backend": "console" in settings.EMAIL_BACKEND.lower(),
        }


def send_managed_user_welcome_email(
    *,
    user: User,
    plain_password: str,
    created_by: User | None = None,
    login_url: str | None = None,
) -> dict[str, str | bool]:
    """Send a welcome email with role, sign-in details, and login link when an admin creates a user."""
    role_labels = {
        User.Role.ORGANIZER: "Admin / Organizer",
        User.Role.DOOR_STAFF: "Door Staff (QR Gate Scanner)",
        User.Role.ATTENDEE: "Attendee",
    }
    role_label = role_labels.get(user.role, user.role)
    inviter = created_by.full_name if created_by else "GatePass Admin"
    reply_to = [created_by.email] if created_by and created_by.email else None
    resolved_login_url = (login_url or "http://localhost/login").strip()

    text_body = (
        f"Hello {user.full_name},\n\n"
        f"{inviter} has created a GatePass account for you.\n\n"
        f"Role: {role_label}\n"
        f"Email: {user.email}\n"
        + (f"Phone: {user.phone_number}\n" if user.phone_number else "")
        + f"Temporary Password: {plain_password}\n\n"
        f"Sign in here: {resolved_login_url}\n\n"
        f"Please sign in and change your password after your first login.\n\n"
        f"GatePass — Discover Events. Get Tickets. Enter with Confidence.\n"
    )

    html_body = (
        f"<div style='font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a;'>"
        f"<div style='background:#3730a3;color:#ffffff;padding:20px;border-radius:16px;'>"
        f"<p style='margin:0;font-size:11px;font-weight:700;letter-spacing:1.5px;color:#fcd34d;'>GATEPASS ACCOUNT CREATED</p>"
        f"<h1 style='margin:6px 0 4px;font-size:20px;'>Welcome, {escape(user.full_name)}!</h1>"
        f"<p style='margin:0;font-size:13px;color:#e0e7ff;'>{escape(inviter)} added you to GatePass as <strong>{escape(role_label)}</strong>.</p>"
        f"</div>"
        f"<div style='margin-top:16px;background:#ffffff;border:1px solid #cbd5e1;border-radius:14px;padding:18px;font-size:14px;'>"
        f"<p style='margin:0 0 8px;'><strong>Role:</strong> {escape(role_label)}</p>"
        f"<p style='margin:0 0 8px;'><strong>Email:</strong> {escape(user.email)}</p>"
        + (
            f"<p style='margin:0 0 8px;'><strong>Phone:</strong> {escape(user.phone_number)}</p>"
            if user.phone_number
            else ""
        )
        + f"<p style='margin:0;'><strong>Password:</strong> <code style='background:#f1f5f9;padding:3px 8px;border-radius:6px;font-size:13px;'>{escape(plain_password)}</code></p>"
        f"</div>"
        f"<div style='margin-top:20px;text-align:center;'>"
        f"<a href='{escape(resolved_login_url)}' style='display:inline-block;background:#3730a3;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 28px;border-radius:12px;'>Sign In to GatePass &rarr;</a>"
        f"<p style='margin:10px 0 0;font-size:12px;color:#64748b;'>Or open: <a href='{escape(resolved_login_url)}' style='color:#3730a3;'>{escape(resolved_login_url)}</a></p>"
        f"</div>"
        f"<p style='margin-top:18px;font-size:12px;color:#64748b;'>For security, please change your password in Settings after signing in.</p>"
        f"</div>"
    )

    msg = EmailMultiAlternatives(
        subject=f"Welcome to GatePass — Your {role_label} Account",
        body=text_body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        to=[user.email],
        reply_to=reply_to,
    )
    msg.attach_alternative(html_body, "text/html")

    try:
        msg.send(fail_silently=False)
        return {
            "sent": True,
            "recipient": user.email,
            "is_console_backend": "console" in settings.EMAIL_BACKEND.lower(),
        }
    except Exception as exc:
        logger.warning("Welcome email failed for %s: %s", user.email, exc)
        return {
            "sent": False,
            "recipient": user.email,
            "error": str(exc),
            "is_console_backend": "console" in settings.EMAIL_BACKEND.lower(),
        }
