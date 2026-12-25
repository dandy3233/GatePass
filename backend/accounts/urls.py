"""URL routes for GatePass authentication endpoints."""

from django.urls import path

from accounts.views import (
    ChangePasswordView,
    CsrfTokenView,
    CurrentUserView,
    LoginView,
    LogoutView,
    PhoneCheckoutAuthView,
    RegisterView,
    SetPasswordView,
)

urlpatterns = [
    path("csrf/", CsrfTokenView.as_view(), name="auth-csrf"),
    path("register/", RegisterView.as_view(), name="auth-register"),
    path("login/", LoginView.as_view(), name="auth-login"),
    path("phone-checkout/", PhoneCheckoutAuthView.as_view(), name="auth-phone-checkout"),
    path("set-password/", SetPasswordView.as_view(), name="auth-set-password"),
    path("change-password/", ChangePasswordView.as_view(), name="auth-change-password"),
    path("logout/", LogoutView.as_view(), name="auth-logout"),
    path("me/", CurrentUserView.as_view(), name="auth-me"),
]
