"""Authentication and account management services."""

from django.contrib.auth import authenticate
from django.db import transaction
from django.http import HttpRequest

from accounts.models import User
from accounts.utils import normalize_phone_number
from config.exceptions import DomainError, ForbiddenError, ValidationDomainError


def register_attendee(
    *,
    email: str,
    full_name: str,
    password: str,
    phone_number: str | None = None,
) -> User:
    """Create a public attendee account; never allows non-attendee roles."""
    normalized_phone = (
        normalize_phone_number(phone_number)
        if phone_number and phone_number.strip()
        else None
    )
    return User.objects.create_user(
        email=email.strip().lower(),
        phone_number=normalized_phone,
        full_name=full_name.strip(),
        password=password,
        role=User.Role.ATTENDEE,
    )


def authenticate_user(
    request: HttpRequest | None,
    *,
    identifier: str | None = None,
    email: str | None = None,
    password: str,
) -> User | None:
    """Authenticate an active GatePass user by email or phone number + password."""
    raw_identifier = (identifier if identifier is not None else email or "").strip()
    if not raw_identifier:
        return None

    if "@" in raw_identifier:
        lookup_email = raw_identifier.lower()
    else:
        try:
            normalized_phone = normalize_phone_number(raw_identifier)
        except ValueError:
            return None
        matched = User.objects.filter(phone_number=normalized_phone).only("email").first()
        if matched is None:
            return None
        lookup_email = matched.email

    user = authenticate(request=request, username=lookup_email, password=password)
    if user is None or not user.is_active:
        return None
    return user


def phone_checkout_authenticate(
    request: HttpRequest | None,
    *,
    full_name: str,
    phone_number: str,
    email: str | None = None,
    password: str | None = None,
) -> tuple[User, bool]:
    """
    Sign in or create a quick-checkout ATTENDEE session using Ethiopian phone + contact info.

    Prevents privilege escalation and blocks unauthorized takeover of existing accounts.
    """
    cleaned_name = full_name.strip()
    if len(cleaned_name) < 2:
        raise ValidationDomainError("Full name must be at least 2 characters.")

    try:
        normalized_phone = normalize_phone_number(phone_number)
    except ValueError as exc:
        raise ValidationDomainError(str(exc)) from exc

    cleaned_email = email.strip().lower() if email and email.strip() else ""

    with transaction.atomic():
        by_phone = User.objects.filter(phone_number=normalized_phone).first()
        by_email = (
            User.objects.filter(email__iexact=cleaned_email).first()
            if cleaned_email
            else None
        )

        if by_phone and by_email and by_phone.id != by_email.id:
            raise ValidationDomainError(
                "This phone number and email belong to two different accounts."
            )

        existing = by_phone or by_email
        if existing is not None:
            if existing.role != User.Role.ATTENDEE:
                raise ForbiddenError(
                    "This phone or email belongs to an Organizer or Door Staff account. Please sign in on the Login page."
                )

            if existing.has_usable_password():
                if not password:
                    raise DomainError(
                        "An account already exists for this phone or email. Enter your password to continue.",
                        code="PASSWORD_REQUIRED",
                        http_status=409,
                    )
                authenticated = authenticate_user(
                    request,
                    identifier=existing.email,
                    password=password,
                )
                if authenticated is None:
                    raise DomainError(
                        "Incorrect password for this account.",
                        code="INVALID_CREDENTIALS",
                        http_status=401,
                    )
                return authenticated, False

            raise DomainError(
                "An attendee pass was already claimed with this phone number. Sign in with password or use another phone number.",
                code="PHONE_ALREADY_REGISTERED",
                http_status=409,
            )

        digits = "".join(ch for ch in normalized_phone if ch.isdigit())
        final_email = cleaned_email or f"phone.{digits}@attendee.gatepass.et"
        user = User.objects.create_user(
            email=final_email,
            phone_number=normalized_phone,
            full_name=cleaned_name,
            password=password if password else None,
            role=User.Role.ATTENDEE,
        )
        return user, True
