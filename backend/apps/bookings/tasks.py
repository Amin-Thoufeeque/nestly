import logging

from celery import shared_task
from django.db import transaction
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services.hold_service import release_hold_locks
from apps.bookings.services.lockout_service import record_checkout_failure

logger = logging.getLogger(__name__)

EXPIRATION_BATCH_SIZE = 100


@shared_task(name="apps.bookings.tasks.expire_booking_holds")
def expire_booking_holds(batch_size: int = EXPIRATION_BATCH_SIZE) -> int:
    """
    Expire overdue HOLD bookings in batches, update CheckoutLockout counters,
    and release Redis locks after the database transaction commits.
    """
    total_expired = 0

    while True:
        now = timezone.now()
        lock_targets = []

        with transaction.atomic():
            overdue_bookings = list(
                Booking.objects.select_for_update(skip_locked=True)
                .select_related("guest")
                .filter(
                    status=BookingStatus.HOLD,
                    hold_expires_at__lte=now,
                )
                .order_by("hold_expires_at")[:batch_size]
            )

            if not overdue_bookings:
                break

            for booking in overdue_bookings:
                # Re-verify state after acquiring the row lock.
                if booking.status != BookingStatus.HOLD or booking.hold_expires_at > now:
                    continue

                booking.status = BookingStatus.EXPIRED
                booking.expired_at = now
                booking.save(update_fields=["status", "expired_at", "updated_at"])

                record_checkout_failure(booking.guest)
                lock_targets.append(
                    (
                        booking.property_id,
                        booking.check_in_date,
                        booking.check_out_date,
                        str(booking.hold_token),
                    )
                )
                total_expired += 1

        # Release Redis locks outside the DB transaction.
        for prop_id, check_in, check_out, hold_token in lock_targets:
            release_hold_locks(
                property_id=prop_id,
                check_in_date=check_in,
                check_out_date=check_out,
                hold_token=hold_token,
            )

        if len(overdue_bookings) < batch_size:
            break

    if total_expired:
        logger.info("Expired %s overdue booking hold(s).", total_expired)

    return total_expired
