import logging
import uuid
from datetime import date, timedelta

from django.core.exceptions import ObjectDoesNotExist
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.accounts.models import UserRole
from apps.bookings.models import Booking, BookingStatus
from apps.properties.models import (
    Property,
    PropertyApprovalStatus,
    PropertyOperationalStatus,
)
from .exceptions import (
    BookingNotFoundError,
    BookingPermissionError,
    BookingServiceError,
    DatesAlreadyHeldError,
    InvalidBookingStateError,
)
from .hold_service import acquire_hold_locks, release_hold_locks
from .lockout_service import check_checkout_allowed, record_checkout_failure

logger = logging.getLogger(__name__)

HOLD_DURATION = timedelta(minutes=15)
MAX_BOOKING_NIGHTS = 90


def _validate_guest_eligible(guest) -> None:
    if not guest or not guest.is_authenticated:
        raise BookingPermissionError("Authentication is required to create a booking.")

    if not guest.is_active or guest.is_blocked:
        raise BookingPermissionError("Your account is inactive or blocked.")

    if guest.role != UserRole.GUEST:
        raise BookingPermissionError("Only guest accounts can create bookings.")


def _validate_dates_and_guests(
    check_in_date: date,
    check_out_date: date,
    guest_count: int,
) -> int:
    today = timezone.localdate()
    if check_in_date < today:
        raise BookingServiceError(
            "Check-in date cannot be in the past.",
            code="INVALID_DATES",
        )

    if check_out_date <= check_in_date:
        raise BookingServiceError(
            "Check-out date must be after check-in date.",
            code="INVALID_DATES",
        )

    nights = (check_out_date - check_in_date).days
    if nights > MAX_BOOKING_NIGHTS:
        raise BookingServiceError(
            f"Bookings cannot exceed {MAX_BOOKING_NIGHTS} nights.",
            code="INVALID_DATES",
        )

    if guest_count <= 0:
        raise BookingServiceError(
            "Guest count must be at least 1.",
            code="INVALID_GUEST_COUNT",
        )

    return nights


def _validate_property_bookable(prop: Property | None, guest_id: int, guest_count: int) -> Property:
    if prop is None:
        raise BookingNotFoundError("Property not found.")

    if prop.owner_id == guest_id:
        raise BookingPermissionError("You cannot book your own property.")

    if prop.operational_status != PropertyOperationalStatus.ACTIVE:
        raise BookingServiceError(
            "This property is currently inactive.",
            code="PROPERTY_UNAVAILABLE",
        )

    try:
        approval_status = prop.approval.status
    except ObjectDoesNotExist:
        approval_status = None

    if approval_status != PropertyApprovalStatus.APPROVED:
        raise BookingServiceError(
            "This property is not approved for booking.",
            code="PROPERTY_UNAVAILABLE",
        )

    try:
        is_blocked = prop.block is not None
    except ObjectDoesNotExist:
        is_blocked = False

    if is_blocked:
        raise BookingServiceError(
            "This property is currently unavailable for booking.",
            code="PROPERTY_UNAVAILABLE",
        )

    if guest_count > prop.max_guests:
        raise BookingServiceError(
            f"This property supports a maximum of {prop.max_guests} guests.",
            code="INVALID_GUEST_COUNT",
        )

    return prop


def _expire_overdue_holds_for_property(property_id: int, now) -> list[tuple[int, date, date, str]]:
    """
    Transition overdue HOLD bookings for a property to EXPIRED inside an active
    transaction so they no longer block availability.
    Returns lock tuples to release in Redis after commit.
    """
    overdue_holds = list(
        Booking.objects.select_for_update(skip_locked=True)
        .select_related("guest")
        .filter(
            property_id=property_id,
            status=BookingStatus.HOLD,
            hold_expires_at__lte=now,
        )
    )

    released_targets: list[tuple[int, date, date, str]] = []
    for hold in overdue_holds:
        hold.status = BookingStatus.EXPIRED
        hold.expired_at = now
        hold.save(update_fields=["status", "expired_at", "updated_at"])
        record_checkout_failure(hold.guest)
        released_targets.append(
            (hold.property_id, hold.check_in_date, hold.check_out_date, str(hold.hold_token))
        )

    return released_targets


def create_booking_hold(
    *,
    guest,
    property_id: int,
    check_in_date: date,
    check_out_date: date,
    guest_count: int,
    cancellation_policy_accepted: bool = False,
) -> Booking:
    """
    Create a 15-minute temporary booking hold backed by PostgreSQL and Redis.
    """
    _validate_guest_eligible(guest)
    nights = _validate_dates_and_guests(check_in_date, check_out_date, guest_count)

    now = timezone.now()
    hold_token = uuid.uuid4()
    hold_expires_at = now + HOLD_DURATION
    locks_acquired = False

    try:
        with transaction.atomic():
            check_checkout_allowed(guest)

            prop = (
                Property.objects.select_for_update(of=("self",))
                .select_related("approval", "block", "owner")
                .filter(id=property_id)
                .first()
            )
            prop = _validate_property_bookable(prop, guest.id, guest_count)

            expired_targets = _expire_overdue_holds_for_property(prop.id, now)
            if expired_targets:
                transaction.on_commit(
                    lambda targets=expired_targets: [
                        release_hold_locks(*target) for target in targets
                    ]
                )

            has_overlap = Booking.objects.filter(
                property=prop,
                status__in=[BookingStatus.HOLD, BookingStatus.CONFIRMED],
                check_in_date__lt=check_out_date,
                check_out_date__gt=check_in_date,
            ).exists()

            if has_overlap:
                raise DatesAlreadyHeldError()

            nightly_price_paise = prop.price_per_night_paise
            total_amount_paise = nightly_price_paise * nights

            booking = Booking.objects.create(
                guest=guest,
                property=prop,
                owner=prop.owner,
                status=BookingStatus.HOLD,
                check_in_date=check_in_date,
                check_out_date=check_out_date,
                nights=nights,
                guest_count=guest_count,
                nightly_price_paise=nightly_price_paise,
                total_amount_paise=total_amount_paise,
                property_title_snapshot=prop.title[:200],
                cancellation_policy_accepted_at=now if cancellation_policy_accepted else None,
                hold_token=hold_token,
                hold_expires_at=hold_expires_at,
            )

            acquire_hold_locks(
                property_id=prop.id,
                check_in_date=check_in_date,
                check_out_date=check_out_date,
                hold_token=str(booking.hold_token),
            )
            locks_acquired = True

        return booking

    except IntegrityError as exc:
        if locks_acquired:
            release_hold_locks(
                property_id=property_id,
                check_in_date=check_in_date,
                check_out_date=check_out_date,
                hold_token=str(hold_token),
            )
        logger.warning(
            "Database exclusion constraint prevented overlap for property_id=%s: %s",
            property_id,
            exc,
        )
        raise DatesAlreadyHeldError() from exc
    except Exception:
        if locks_acquired:
            release_hold_locks(
                property_id=property_id,
                check_in_date=check_in_date,
                check_out_date=check_out_date,
                hold_token=str(hold_token),
            )
        raise


def cancel_booking_hold(*, booking_id: int, user) -> Booking:
    """
    Cancel an active HOLD booking owned by the authenticated guest,
    release its Redis locks, and record a checkout failure.
    """
    if not user or not user.is_authenticated:
        raise BookingPermissionError("Authentication is required.")

    now = timezone.now()
    with transaction.atomic():
        booking = (
            Booking.objects.select_for_update()
            .filter(id=booking_id)
            .first()
        )
        if booking is None:
            raise BookingNotFoundError()

        if booking.guest_id != user.id:
            raise BookingPermissionError("You can only cancel your own booking.")

        if booking.status == BookingStatus.CANCELLED:
            return booking

        if booking.status != BookingStatus.HOLD:
            raise InvalidBookingStateError(
                "Only active checkout holds can be cancelled."
            )

        booking.status = BookingStatus.CANCELLED
        booking.cancelled_at = now
        booking.save(update_fields=["status", "cancelled_at", "updated_at"])

        record_checkout_failure(user)

        transaction.on_commit(
            lambda b_prop=booking.property_id,
            b_in=booking.check_in_date,
            b_out=booking.check_out_date,
            b_tok=str(booking.hold_token): release_hold_locks(
                property_id=b_prop,
                check_in_date=b_in,
                check_out_date=b_out,
                hold_token=b_tok,
            )
        )

    return booking


def get_booking_for_user(*, booking_id: int, user) -> Booking:
    """Retrieve a booking if the authenticated user is the guest or property owner."""
    if not user or not user.is_authenticated:
        raise BookingPermissionError("Authentication is required.")

    booking = (
        Booking.objects.select_related("property", "guest", "owner")
        .filter(id=booking_id)
        .first()
    )
    if booking is None:
        raise BookingNotFoundError()

    if booking.guest_id != user.id and booking.owner_id != user.id and not user.is_admin:
        raise BookingPermissionError("You do not have access to this booking.")

    return booking
