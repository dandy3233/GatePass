"""Role-based and object-level DRF permission classes."""

from rest_framework.permissions import BasePermission
from rest_framework.request import Request
from rest_framework.views import APIView

from accounts.models import User


class HasRolePermission(BasePermission):
    """Base permission requiring authenticated active user with specific role."""

    allowed_roles: tuple[str, ...] = ()

    def has_permission(self, request: Request, view: APIView) -> bool:
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.is_active
            and user.role in self.allowed_roles
        )


class IsOrganizer(HasRolePermission):
    """Allow access only to authenticated organizers."""

    allowed_roles = (User.Role.ORGANIZER,)


class IsAttendee(HasRolePermission):
    """Allow access only to authenticated attendees."""

    allowed_roles = (User.Role.ATTENDEE,)


class IsDoorStaff(HasRolePermission):
    """Allow access only to authenticated door staff."""

    allowed_roles = (User.Role.DOOR_STAFF,)


class IsEventOrganizer(BasePermission):
    """Object-level permission restricting event mutations to its owning organizer."""

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        organizer_id = getattr(obj, "organizer_id", None)
        if organizer_id is None and hasattr(obj, "event"):
            organizer_id = obj.event.organizer_id
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.ORGANIZER
            and organizer_id == request.user.id
        )


class IsAttendeeOwner(BasePermission):
    """Object-level permission restricting orders/tickets to the owning attendee."""

    def has_object_permission(self, request: Request, view: APIView, obj) -> bool:
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.role == User.Role.ATTENDEE
            and getattr(obj, "attendee_id", None) == request.user.id
        )
