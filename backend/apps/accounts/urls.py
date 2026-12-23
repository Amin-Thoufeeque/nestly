from django.urls import path
from .views import (RegisterView, LoginView, UserProfileView, VerifyEmailView, ResendOTPView, AdminUserListView,
                    ForgotPasswordView, VerifyPasswordResetOTPView, ResetPasswordView, AdminUserStatusView,
                    CustomTokenRefreshView, AdminCreateView, OwnerBankDetailsView,
                    GoogleAuthView, GoogleAuthConfigView)

urlpatterns = [
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/verify-email/", VerifyEmailView.as_view(), name="verify-email"),
    path("auth/login/", LoginView.as_view(), name="login"),
    path("auth/google/", GoogleAuthView.as_view(), name="google-auth"),
    path("auth/google/config/", GoogleAuthConfigView.as_view(), name="google-auth-config"),
    path("auth/profile/", UserProfileView.as_view(), name="profile"),
    path("auth/resend-otp/", ResendOTPView.as_view(), name="resend-otp",),
    path(
        "admin/users/",
        AdminUserListView.as_view(),
        name="admin-users"
    ),
    path(
        "auth/forgot-password/",
        ForgotPasswordView.as_view(),
        name="forgot-password",
    ),
    path(
        "auth/verify-reset-otp/",
        VerifyPasswordResetOTPView.as_view(),
        name="verify-reset-otp",
    ),
    path(
        "auth/reset-password/",
        ResetPasswordView.as_view(),
        name="reset-password",
    ),
    path(
        "admin/users/<int:user_id>/status/",
        AdminUserStatusView.as_view(),
        name="admin-user-status"
    ),
    path(
        "auth/token/refresh/",
        CustomTokenRefreshView.as_view(),
        name="token-refresh",
    ),
    path(
        "admin/create/",
        AdminCreateView.as_view(),
        name="admin-create",
    ),
    path(
        "owner/bank-details/",
        OwnerBankDetailsView.as_view(),
        name="owner-bank-details",
    ),
]
