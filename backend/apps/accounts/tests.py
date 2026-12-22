import json
import urllib.error
from io import BytesIO
from unittest.mock import MagicMock, patch

from django.core import signing
from django.test import SimpleTestCase, override_settings
from rest_framework.test import APIRequestFactory

from .models import OTPPurpose
from .services.otp_services import BREVO_EMAIL_API_URL, send_otp_email
from .views import (
    ForgotPasswordView,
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
