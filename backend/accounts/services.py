"""Authentication and account management services."""

from django.contrib.auth import authenticate
from django.http import HttpRequest

from accounts.models import User


def register_attendee(*, email: str, full_name: str, password: str) -> User:
    """Create a public attendee account; never allows non-attendee roles."""
    return User.objects.create_user(
        email=email.strip().lower(),
        full_name=full_name.strip(),
        password=password,
        role=User.Role.ATTENDEE,
    )


def authenticate_user(
    request: HttpRequest | None, *, email: str, password: str
) -> User | None:
    """Authenticate an active GatePass user by normalized email and password."""
    normalized_email = email.strip().lower()
    user = authenticate(request=request, username=normalized_email, password=password)
    if user is None or not user.is_active:
        return None
    return user
