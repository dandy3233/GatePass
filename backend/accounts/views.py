"""Authentication API views using Django sessions and CSRF protection."""

from django.contrib.auth import login, logout, update_session_auth_hash
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    PhoneCheckoutAuthSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    SetPasswordSerializer,
    UserSerializer,
)
from accounts.services import (
    authenticate_user,
    phone_checkout_authenticate,
    register_attendee,
)
from tickets.email_delivery import send_registration_email


class CsrfTokenView(APIView):
    """Ensure a CSRF cookie is issued for same-origin browser clients."""

    authentication_classes = []
    permission_classes = [AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def get(self, request: Request) -> Response:
        return Response({"csrfToken": get_token(request)}, status=status.HTTP_200_OK)


class RegisterView(APIView):
    """Public endpoint to register an ATTENDEE account and establish a session."""

    permission_classes = [AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = register_attendee(
            email=serializer.validated_data["email"],
            phone_number=serializer.validated_data.get("phone_number"),
            full_name=serializer.validated_data["full_name"],
            password=serializer.validated_data["password"],
        )
        login(request._request, user)
        email_status = send_registration_email(user=user)
        return Response(
            {"user": UserSerializer(user).data, "email_delivery": email_status},
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    """Authenticate an existing user by email or phone number and start a session."""

    permission_classes = [AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = authenticate_user(
            request._request,
            identifier=serializer.validated_data["identifier"],
            password=serializer.validated_data["password"],
        )
        if user is None:
            return Response(
                {
                    "code": "INVALID_CREDENTIALS",
                    "detail": "Invalid email/phone or password.",
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )

        login(request._request, user)
        return Response({"user": UserSerializer(user).data}, status=status.HTTP_200_OK)


class PhoneCheckoutAuthView(APIView):
    """Register/sign in a quick-checkout attendee session by Ethiopian phone number."""

    permission_classes = [AllowAny]

    @method_decorator(ensure_csrf_cookie)
    def post(self, request: Request) -> Response:
        serializer = PhoneCheckoutAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user, created = phone_checkout_authenticate(
            request._request,
            full_name=serializer.validated_data["full_name"],
            phone_number=serializer.validated_data["phone_number"],
            email=serializer.validated_data.get("email"),
            password=serializer.validated_data.get("password"),
        )
        login(request._request, user)
        return Response(
            {"user": UserSerializer(user).data, "created": created},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class SetPasswordView(APIView):
    """Allow an authenticated user without a password to set one for phone/email login."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        if request.user.has_usable_password():
            return Response(
                {
                    "code": "PASSWORD_ALREADY_SET",
                    "detail": "Your account already has a password configured.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = SetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["password"])
        request.user.save(update_fields=["password", "updated_at"])
        update_session_auth_hash(request._request, request.user)
        return Response({"user": UserSerializer(request.user).data}, status=status.HTTP_200_OK)


class LogoutView(APIView):
    """Terminate the current authenticated session."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        logout(request._request)
        return Response({"detail": "Logged out successfully."}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    """Return or update the currently authenticated user profile."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(
            {"user": UserSerializer(request.user).data},
            status=status.HTTP_200_OK,
        )

    def patch(self, request: Request) -> Response:
        serializer = ProfileUpdateSerializer(
            data=request.data,
            partial=True,
            context={"user": request.user},
        )
        serializer.is_valid(raise_exception=True)

        updated_fields: list[str] = []
        if "full_name" in serializer.validated_data:
            request.user.full_name = serializer.validated_data["full_name"]
            updated_fields.append("full_name")
        if "phone_number" in serializer.validated_data:
            request.user.phone_number = serializer.validated_data["phone_number"]
            updated_fields.append("phone_number")

        if updated_fields:
            updated_fields.append("updated_at")
            request.user.save(update_fields=updated_fields)

        return Response(
            {"user": UserSerializer(request.user).data},
            status=status.HTTP_200_OK,
        )


class ChangePasswordView(APIView):
    """Change the password for an authenticated user and preserve their session."""

    permission_classes = [IsAuthenticated]

    def post(self, request: Request) -> Response:
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if not request.user.check_password(serializer.validated_data["current_password"]):
            return Response(
                {
                    "code": "INVALID_CURRENT_PASSWORD",
                    "detail": "Your current password is incorrect.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password", "updated_at"])
        update_session_auth_hash(request._request, request.user)
        return Response(
            {"detail": "Password updated successfully."},
            status=status.HTTP_200_OK,
        )
