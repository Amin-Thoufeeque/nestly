
import hashlib
import hmac
import logging
import secrets

from datetime import timedelta

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone

from ..models import User, EmailOTP, OTPPurpose


logger = logging.getLogger(__name__)

OTP_EXPIRY_SECONDS = 600
OTP_RESEND_COOLDOWN_SECONDS = 60
OTP_MAX_SENDS_PER_HOUR = 5
OTP_MAX_ATTEMPTS = 5


class OTPRateLimitError(Exception):
    def __init__(self, code, message, retry_after=None):
        self.code = code
        self.message = message
        self.retry_after = retry_after
        super().__init__(message)


def generate_otp():
    """Generate a cryptographically secure 6-digit OTP."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp(user_id, purpose, otp):
    """Generate an HMAC-SHA256 hash of the OTP."""

    secret = getattr(settings, "OTP_SECRET_KEY", None)

    if not secret:
        raise RuntimeError("OTP_SECRET_KEY is not configured.")

    message = f"{user_id}:{purpose}:{otp}".encode("utf-8")

    return hmac.new(
        key=secret.encode("utf-8"),
        msg=message,
        digestmod=hashlib.sha256,
    ).hexdigest()


def send_otp_email(email, otp, purpose):
    """Send the OTP email."""

    if purpose == OTPPurpose.EMAIL_VERIFICATION:
        subject = "Verify your Nestly email"
        message = (
            f"Your Nestly verification code is {otp}.\n\n"
            "This code expires in 10 minutes.\n"
            "Do not share this code with anyone."
        )

    elif purpose == OTPPurpose.PASSWORD_RESET:
        subject = "Reset your Nestly password"
        message = (
            f"Your Nestly password reset code is {otp}.\n\n"
            "This code expires in 10 minutes.\n"
            "Do not share this code with anyone."
        )

    else:
        raise ValueError("Unsupported OTP purpose.")

    send_mail(
        subject=subject,
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[email],
        fail_silently=False,
    )


def _deliver_otp(email, otp, purpose):
    """Deliver OTP after the database transaction commits."""

    try:
        send_otp_email(email, otp, purpose)
    except Exception:
        logger.exception("Failed to send OTP email to %s", email)


def issue_email_otp(user, purpose):
    """
    Create and issue a new OTP.

    Invalidates previous active OTPs and enforces
    resend cooldown and hourly request limits.
    """

    now = timezone.now()

    with transaction.atomic():

        # Lock the user to serialize concurrent OTP requests.
        locked_user = User.objects.select_for_update().get(
            pk=user.pk
        )

        latest_otp = EmailOTP.objects.filter(
            user=locked_user,
            purpose=purpose,
        ).order_by("-created_at", "-pk").first()

        # Check the 60-second resend cooldown.
        if latest_otp:
            elapsed = (now - latest_otp.created_at).total_seconds()

            if elapsed < OTP_RESEND_COOLDOWN_SECONDS:
                retry_after = max(
                    1,
                    int(OTP_RESEND_COOLDOWN_SECONDS - elapsed + 0.999),
                )

                raise OTPRateLimitError(
                    code="OTP_RESEND_COOLDOWN",
                    message="Please wait before requesting another code.",
                    retry_after=retry_after,
                )

        # Check maximum 5 sends in the last hour.
        one_hour_ago = now - timedelta(hours=1)

        sends_in_last_hour = EmailOTP.objects.filter(
            user=locked_user,
            purpose=purpose,
            created_at__gte=one_hour_ago,
        ).count()

        if sends_in_last_hour >= OTP_MAX_SENDS_PER_HOUR:
            oldest_recent_otp = EmailOTP.objects.filter(
                user=locked_user,
                purpose=purpose,
                created_at__gte=one_hour_ago,
            ).order_by("created_at", "pk").first()

            retry_after = max(
                1,
                int(
                    (
                        oldest_recent_otp.created_at
                        + timedelta(hours=1)
                        - now
                    ).total_seconds()
                    + 0.999
                ),
            )

            raise OTPRateLimitError(
                code="OTP_HOURLY_LIMIT",
                message="You have reached the OTP request limit. Try again later.",
                retry_after=retry_after,
            )

        # Invalidate the previous active OTP.
        EmailOTP.objects.filter(
            user=locked_user,
            purpose=purpose,
            used_at__isnull=True,
            invalidated_at__isnull=True,
        ).update(invalidated_at=now)

        # Generate a new OTP.
        otp = generate_otp()

        otp_hash = hash_otp(
            user_id=locked_user.id,
            purpose=purpose,
            otp=otp,
        )

        expires_at = now + timedelta(
            seconds=OTP_EXPIRY_SECONDS
        )

        EmailOTP.objects.create(
            user=locked_user,
            purpose=purpose,
            code_hash=otp_hash,
            expires_at=expires_at,
        )

        # Send email only after successful transaction commit.
        transaction.on_commit(
            lambda: _deliver_otp(
                locked_user.email,
                otp,
                purpose,
            )
        )

    return {
        "expires_in_seconds": OTP_EXPIRY_SECONDS,
        "resend_available_in_seconds": OTP_RESEND_COOLDOWN_SECONDS,
    }


def verify_email_otp(email, otp, purpose):
    """
    Verify an OTP.

    Handles expiration, incorrect attempts,
    attempt limits and successful verification.
    """

    now = timezone.now()

    with transaction.atomic():

        # Lock the user to prevent concurrent verification updates.
        user = User.objects.select_for_update().filter(
            email__iexact=email
        ).first()

        if not user:
            return {"status": "OTP_NOT_FOUND"}

        # Already verified.
        if (
            purpose == OTPPurpose.EMAIL_VERIFICATION
            and user.email_verified_at is not None
        ):
            return {"status": "ALREADY_VERIFIED"}

        # Find the latest active OTP.
        otp_record = EmailOTP.objects.select_for_update().filter(
            user=user,
            purpose=purpose,
            used_at__isnull=True,
            invalidated_at__isnull=True,
        ).order_by("-created_at", "-pk").first()

        if not otp_record:
            return {"status": "OTP_NOT_FOUND"}

        # Check expiration.
        if now >= otp_record.expires_at:
            otp_record.invalidated_at = now
            otp_record.save(update_fields=["invalidated_at"])

            return {"status": "OTP_EXPIRED"}

        # Check attempt limit.
        if otp_record.attempts >= OTP_MAX_ATTEMPTS:
            otp_record.invalidated_at = now
            otp_record.save(update_fields=["invalidated_at"])

            return {"status": "OTP_ATTEMPTS_EXCEEDED"}

        # Hash submitted OTP.
        submitted_hash = hash_otp(
            user_id=user.id,
            purpose=purpose,
            otp=otp,
        )

        # Compare hashes safely.
        if not hmac.compare_digest(
            otp_record.code_hash,
            submitted_hash,
        ):
            otp_record.attempts += 1

            if otp_record.attempts >= OTP_MAX_ATTEMPTS:
                otp_record.invalidated_at = now

                otp_record.save(
                    update_fields=["attempts", "invalidated_at"]
                )

                return {"status": "OTP_ATTEMPTS_EXCEEDED"}

            otp_record.save(update_fields=["attempts"])

            return {
                "status": "INVALID_OTP",
                "attempts_remaining": (
                    OTP_MAX_ATTEMPTS - otp_record.attempts
                ),
            }

        # OTP is correct. Mark it as used.
        otp_record.used_at = now
        otp_record.save(update_fields=["used_at"])

        # Complete email verification.
        if purpose == OTPPurpose.EMAIL_VERIFICATION:
            user.email_verified_at = now
            user.save(update_fields=["email_verified_at"])

        return {"status": "SUCCESS"}
