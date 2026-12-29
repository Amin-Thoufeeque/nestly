import logging
from datetime import timedelta

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.bookings.models import CheckoutLockout
from .exceptions import CheckoutLockedOutError

logger = logging.getLogger(__name__)

MAX_CONSECUTIVE_FAILURES = 3
LOCKOUT_DURATION = timedelta(hours=1)


def _get_or_create_locked_lockout(user) -> CheckoutLockout:
    """Fetch and row-lock the user's CheckoutLockout, creating it if absent."""
    lockout = CheckoutLockout.objects.select_for_update().filter(user=user).first()
    if lockout is not None:
        return lockout

    try:
        with transaction.atomic():
            CheckoutLockout.objects.create(user=user)
    except IntegrityError:
        pass

    return CheckoutLockout.objects.select_for_update().get(user=user)


def check_checkout_allowed(user) -> None:
    """
    Verify that the user is not currently locked out from starting checkout.
    Resets the failure counter automatically if an earlier lockout has expired.
    """
    now = timezone.now()
    with transaction.atomic():
        lockout = _get_or_create_locked_lockout(user)

        if lockout.locked_until is not None:
            if lockout.locked_until > now:
                raise CheckoutLockedOutError(lockout.locked_until)

            lockout.consecutive_failures = 0
            lockout.locked_until = None
            lockout.last_reset_at = now
            lockout.save(
                update_fields=[
                    "consecutive_failures",
                    "locked_until",
                    "last_reset_at",
                    "updated_at",
                ]
            )


def record_checkout_failure(user) -> CheckoutLockout:
    """
    Increment consecutive checkout failures for a cancelled or expired hold.
    Locks checkout for 1 hour once consecutive_failures reaches 3.
    """
    now = timezone.now()
    with transaction.atomic():
        lockout = _get_or_create_locked_lockout(user)

        if lockout.locked_until is not None and lockout.locked_until <= now:
            lockout.consecutive_failures = 0
            lockout.locked_until = None
            lockout.last_reset_at = now

        lockout.consecutive_failures += 1
        if lockout.consecutive_failures >= MAX_CONSECUTIVE_FAILURES:
            lockout.locked_until = now + LOCKOUT_DURATION
            logger.info(
                "Checkout locked for user_id=%s until %s",
                user.id,
                lockout.locked_until.isoformat(),
            )

        lockout.save(
            update_fields=[
                "consecutive_failures",
                "locked_until",
                "last_reset_at",
                "updated_at",
            ]
        )
        return lockout


def reset_checkout_failures(user) -> CheckoutLockout:
    """Reset consecutive checkout failures after a successful booking confirmation."""
    now = timezone.now()
    with transaction.atomic():
        lockout = _get_or_create_locked_lockout(user)
        lockout.consecutive_failures = 0
        lockout.locked_until = None
        lockout.last_reset_at = now
        lockout.save(
            update_fields=[
                "consecutive_failures",
                "locked_until",
                "last_reset_at",
                "updated_at",
            ]
        )
        return lockout
