import json
import urllib.error
from io import BytesIO
from unittest.mock import MagicMock, patch

from django.core import signing
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient, APIRequestFactory

from .models import OTPPurpose, User, UserRole
from .serializers import UserSerializer
from .services.google_auth_services import (
    GoogleAuthError,
    exchange_code_for_id_token,
    verify_google_id_token,
)
from .services.otp_services import BREVO_EMAIL_API_URL, send_otp_email
from .views import (
    ForgotPasswordView,
    GoogleAuthConfigView,
    GoogleAuthView,
    ResetPasswordView,
    VerifyPasswordResetOTPView,
)


class BrevoOTPEmailTests(SimpleTestCase):
    @override_settings(
        BREVO_API_KEY="test-brevo-key",
        BREVO_SENDER_EMAIL="sender@nestly.com",
        BREVO_SENDER_NAME="Nestly",
    )
    @patch("apps.accounts.services.otp_services.urllib.request.urlopen")
    def test_send_otp_email_verification_success(self, mock_urlopen):
        mock_response = MagicMock()
        mock_response.status = 201
        mock_urlopen.return_value.__enter__.return_value = mock_response

        send_otp_email("user@example.com", "123456", OTPPurpose.EMAIL_VERIFICATION)

        mock_urlopen.assert_called_once()
        request = mock_urlopen.call_args[0][0]
        self.assertEqual(request.full_url, BREVO_EMAIL_API_URL)
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.get_header("Api-key"), "test-brevo-key")
        self.assertEqual(request.get_header("Content-type"), "application/json")

        payload = json.loads(request.data.decode("utf-8"))
        self.assertEqual(
            payload["sender"],
            {"name": "Nestly", "email": "sender@nestly.com"},
        )
        self.assertEqual(payload["to"], [{"email": "user@example.com"}])
        self.assertEqual(payload["subject"], "Verify your Nestly email")
        self.assertIn("123456", payload["textContent"])
        self.assertIn("123456", payload["htmlContent"])

    @override_settings(
        BREVO_API_KEY="test-brevo-key",
        BREVO_SENDER_EMAIL="sender@nestly.com",
        BREVO_SENDER_NAME="Nestly",
    )
    @patch("apps.accounts.services.otp_services.urllib.request.urlopen")
    def test_send_otp_password_reset_success(self, mock_urlopen):
        mock_response = MagicMock()
        mock_response.status = 201
        mock_urlopen.return_value.__enter__.return_value = mock_response

        send_otp_email("user@example.com", "654321", OTPPurpose.PASSWORD_RESET)

        request = mock_urlopen.call_args[0][0]
        payload = json.loads(request.data.decode("utf-8"))
        self.assertEqual(payload["subject"], "Reset your Nestly password")
        self.assertIn("654321", payload["textContent"])
        self.assertIn("654321", payload["htmlContent"])

    @override_settings(BREVO_API_KEY="", BREVO_SENDER_EMAIL="sender@nestly.com")
    def test_send_otp_raises_when_not_configured(self):
        with self.assertRaises(RuntimeError):
            send_otp_email("user@example.com", "123456", OTPPurpose.EMAIL_VERIFICATION)

    @override_settings(
        BREVO_API_KEY="test-brevo-key",
        BREVO_SENDER_EMAIL="sender@nestly.com",
    )
    def test_send_otp_raises_for_unsupported_purpose(self):
        with self.assertRaises(ValueError):
            send_otp_email("user@example.com", "123456", "UNKNOWN_PURPOSE")

    @override_settings(
        BREVO_API_KEY="test-brevo-key",
        BREVO_SENDER_EMAIL="sender@nestly.com",
    )
    @patch("apps.accounts.services.otp_services.urllib.request.urlopen")
    def test_send_otp_raises_on_http_error(self, mock_urlopen):
        mock_urlopen.side_effect = urllib.error.HTTPError(
            url=BREVO_EMAIL_API_URL,
            code=401,
            msg="Unauthorized",
            hdrs={},
            fp=BytesIO(b'{"message":"Invalid API key"}'),
        )

        with self.assertRaises(RuntimeError) as ctx:
            send_otp_email("user@example.com", "123456", OTPPurpose.EMAIL_VERIFICATION)

        self.assertIn("401", str(ctx.exception))
        self.assertIn("Invalid API key", str(ctx.exception))


class BlockedUserPasswordResetTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    @patch("apps.accounts.views.issue_email_otp")
    @patch("apps.accounts.views.User.objects.filter")
    def test_forgot_password_rejects_blocked_user(self, mock_filter, mock_issue):
        blocked_user = MagicMock(is_active=True, is_blocked=True)
        mock_filter.return_value.first.return_value = blocked_user

        request = self.factory.post(
            "/api/auth/forgot-password/",
            {"email": "blocked@example.com"},
            format="json",
        )
        response = ForgotPasswordView.as_view()(request)

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["error"]["code"], "ACCOUNT_BLOCKED")
        mock_issue.assert_not_called()

    @patch("apps.accounts.views.User.objects.filter")
    @patch("apps.accounts.views.verify_email_otp")
    def test_verify_reset_otp_rejects_blocked_user(self, mock_verify, mock_filter):
        mock_verify.return_value = {"status": "SUCCESS"}
        blocked_user = MagicMock(is_active=True, is_blocked=True)
        mock_filter.return_value.first.return_value = blocked_user

        request = self.factory.post(
            "/api/auth/verify-reset-otp/",
            {"email": "blocked@example.com", "otp": "123456"},
            format="json",
        )
        response = VerifyPasswordResetOTPView.as_view()(request)

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["error"]["code"], "ACCOUNT_BLOCKED")

    @patch("apps.accounts.views.User.objects.filter")
    def test_reset_password_rejects_blocked_user(self, mock_filter):
        blocked_user = MagicMock(is_active=True, is_blocked=True)
        mock_filter.return_value.first.return_value = blocked_user

        reset_token = signing.dumps(
            42,
            salt=ResetPasswordView.RESET_TOKEN_SALT,
        )
        request = self.factory.post(
            "/api/auth/reset-password/",
            {
                "reset_token": reset_token,
                "password": "StrongPassword1!",
                "confirm_password": "StrongPassword1!",
            },
            format="json",
        )
        response = ResetPasswordView.as_view()(request)

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["error"]["code"], "ACCOUNT_BLOCKED")
        blocked_user.set_password.assert_not_called()


class GoogleAuthServiceTests(SimpleTestCase):
    @override_settings(
        GOOGLE_OAUTH_CLIENT_ID="test-client-id",
        GOOGLE_OAUTH_CLIENT_SECRET="test-client-secret",
    )
    @patch("apps.accounts.services.google_auth_services.urllib.request.urlopen")
    def test_exchange_code_for_id_token_success(self, mock_urlopen):
        mock_response = MagicMock()
        mock_response.read.return_value = json.dumps({"id_token": "raw-id-token"}).encode("utf-8")
        mock_urlopen.return_value.__enter__.return_value = mock_response

        token = exchange_code_for_id_token("auth-code-123")

        self.assertEqual(token, "raw-id-token")
        mock_urlopen.assert_called_once()

    @override_settings(GOOGLE_OAUTH_CLIENT_ID="", GOOGLE_OAUTH_CLIENT_SECRET="")
    def test_exchange_code_raises_when_not_configured(self):
        with self.assertRaises(GoogleAuthError) as ctx:
            exchange_code_for_id_token("auth-code-123")

        self.assertEqual(ctx.exception.code, "GOOGLE_OAUTH_NOT_CONFIGURED")
        self.assertEqual(ctx.exception.status_code, 503)

    @override_settings(GOOGLE_OAUTH_CLIENT_ID="test-client-id")
    @patch("apps.accounts.services.google_auth_services.google_id_token.verify_oauth2_token")
    def test_verify_google_id_token_success(self, mock_verify):
        mock_verify.return_value = {
            "iss": "https://accounts.google.com",
            "email": "Evelyn@Example.com",
            "email_verified": True,
            "name": "Evelyn Vane",
            "picture": "https://example.com/avatar.jpg",
            "sub": "google-sub-1",
        }

        claims = verify_google_id_token("raw-id-token")

        self.assertEqual(claims["email"], "evelyn@example.com")
        self.assertEqual(claims["name"], "Evelyn Vane")
        self.assertEqual(claims["picture"], "https://example.com/avatar.jpg")

    @override_settings(GOOGLE_OAUTH_CLIENT_ID="test-client-id")
    @patch("apps.accounts.services.google_auth_services.google_id_token.verify_oauth2_token")
    def test_verify_google_id_token_rejects_unverified_email(self, mock_verify):
        mock_verify.return_value = {
            "iss": "https://accounts.google.com",
            "email": "evelyn@example.com",
            "email_verified": False,
        }

        with self.assertRaises(GoogleAuthError) as ctx:
            verify_google_id_token("raw-id-token")

        self.assertEqual(ctx.exception.code, "GOOGLE_EMAIL_NOT_VERIFIED")


class GoogleAuthViewTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    @override_settings(GOOGLE_OAUTH_CLIENT_ID="test-client-id")
    def test_google_auth_config_returns_client_id(self):
        request = self.factory.get("/api/auth/google/config/")
        response = GoogleAuthConfigView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["client_id"], "test-client-id")

    def test_google_auth_requires_code_or_id_token(self):
        request = self.factory.post("/api/auth/google/", {}, format="json")
        response = GoogleAuthView.as_view()(request)

        self.assertEqual(response.status_code, 400)

    @patch("apps.accounts.views.RefreshToken.for_user")
    @patch("apps.accounts.views.User.objects.create_user")
    @patch("apps.accounts.views.User.objects.filter")
    @patch("apps.accounts.views.authenticate_google_user")
    def test_google_auth_creates_new_user_with_requested_role(
        self,
        mock_auth,
        mock_filter,
        mock_create_user,
        mock_refresh_for_user,
    ):
        mock_auth.return_value = {
            "email": "newowner@example.com",
            "name": "New Owner",
            "picture": "https://example.com/pic.jpg",
            "sub": "sub-123",
        }
        mock_filter.return_value.first.return_value = None

        created_user = MagicMock(
            id=10,
            name="New Owner",
            email="newowner@example.com",
            phone=None,
            role=UserRole.OWNER,
            profile_picture_url="https://example.com/pic.jpg",
            is_email_verified=True,
            created_at="2026-12-22T00:00:00Z",
        )
        created_user.has_usable_password.return_value = False
        mock_create_user.return_value = created_user

        mock_refresh = MagicMock()
        mock_refresh.__str__.return_value = "refresh-token"
        mock_refresh.access_token = "access-token"
        mock_refresh_for_user.return_value = mock_refresh

        request = self.factory.post(
            "/api/auth/google/",
            {"code": "google-code", "role": UserRole.OWNER},
            format="json",
        )
        response = GoogleAuthView.as_view()(request)

        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.data["is_new_user"])
        self.assertEqual(response.data["tokens"]["access"], "access-token")
        self.assertEqual(response.data["tokens"]["refresh"], "refresh-token")
        mock_create_user.assert_called_once()
        self.assertEqual(mock_create_user.call_args.kwargs["role"], UserRole.OWNER)
        self.assertIsNone(mock_create_user.call_args.kwargs["phone"])

    @patch("apps.accounts.views.User.objects.filter")
    @patch("apps.accounts.views.authenticate_google_user")
    def test_google_auth_rejects_blocked_user(self, mock_auth, mock_filter):
        mock_auth.return_value = {
            "email": "blocked@example.com",
            "name": "Blocked User",
            "picture": None,
            "sub": "sub-999",
        }
        mock_filter.return_value.first.return_value = MagicMock(
            is_active=True,
            is_blocked=True,
        )

        request = self.factory.post(
            "/api/auth/google/",
            {"id_token": "raw-id-token"},
            format="json",
        )
        response = GoogleAuthView.as_view()(request)

        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.data["error"]["code"], "ACCOUNT_DISABLED")


class SuperAdminCreateAdminTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.superadmin = User.objects.create_superuser(
            email="superadmin@example.com",
            name="Super Admin",
            phone="9876543210",
            password="StrongPassword1!",
        )
        self.regular_admin = User.objects.create_user(
            email="regularadmin@example.com",
            name="Regular Admin",
            phone="9876543211",
            password="StrongPassword1!",
            role=UserRole.ADMIN,
            is_super_admin=False,
            email_verified_at=timezone.now(),
        )
        self.guest = User.objects.create_user(
            email="guestuser@example.com",
            name="Guest User",
            phone="9876543212",
            password="StrongPassword1!",
            role=UserRole.GUEST,
            email_verified_at=timezone.now(),
        )

    def test_user_serializer_exposes_is_super_admin(self):
        self.assertTrue(UserSerializer(self.superadmin).data["is_super_admin"])
        self.assertFalse(UserSerializer(self.regular_admin).data["is_super_admin"])
        self.assertFalse(UserSerializer(self.guest).data["is_super_admin"])

    @patch("apps.accounts.views.issue_email_otp")
    def test_only_superadmin_can_create_admin(self, mock_issue_otp):
        mock_issue_otp.return_value = {
            "expires_in_seconds": 300,
            "resend_available_in_seconds": 60,
        }
        payload = {
            "name": "New Admin",
            "email": "newadmin@example.com",
            "phone": "9876543299",
            "password": "StrongPassword1!",
        }

        self.client.force_authenticate(user=self.guest)
        guest_res = self.client.post("/api/admin/create/", payload, format="json")
        self.assertEqual(guest_res.status_code, 403)

        self.client.force_authenticate(user=self.regular_admin)
        admin_res = self.client.post("/api/admin/create/", payload, format="json")
        self.assertEqual(admin_res.status_code, 403)

        self.client.force_authenticate(user=self.superadmin)
        super_res = self.client.post("/api/admin/create/", payload, format="json")
        self.assertEqual(super_res.status_code, 201)
        self.assertEqual(super_res.data["user"]["role"], UserRole.ADMIN)
        self.assertFalse(super_res.data["user"]["email_verified"])
        self.assertEqual(super_res.data["otp_expires_in_seconds"], 300)
        self.assertEqual(super_res.data["resend_available_in_seconds"], 60)
        mock_issue_otp.assert_called_once()
        self.assertEqual(
            mock_issue_otp.call_args.kwargs["purpose"],
            OTPPurpose.EMAIL_VERIFICATION,
        )
