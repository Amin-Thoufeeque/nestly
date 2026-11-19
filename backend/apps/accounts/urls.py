from django.urls import path
from .views import RegisterView, LoginView, UserProfileView,VerifyEmailView,ResendOTPView,AdminUserListView

urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("verify-email/", VerifyEmailView.as_view(), name="verify-email"),
    path("login/", LoginView.as_view(), name="login"),
    path("profile/", UserProfileView.as_view(), name="profile"),
    path("resend-otp/",ResendOTPView.as_view(),name="resend-otp",),
        path(
        "admin/users/",
        AdminUserListView.as_view(),
        name="admin-users"
    ),
]