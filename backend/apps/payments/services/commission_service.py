import logging
from decimal import Decimal

from django.utils import timezone

from apps.payments.models import CommissionRecord, CommissionStatus, Payment
from .exceptions import PaymentServiceError, PaymentStateConflictError

logger = logging.getLogger(__name__)

# ₹80,000.00 expressed in integer paise
HIGH_COMMISSION_THRESHOLD_PAISE = 8_000_000

STANDARD_COMMISSION_RATE_BPS = 1000  # 10.00%
HIGH_COMMISSION_RATE_BPS = 2000  # 20.00%

STANDARD_COMMISSION_RATE_PERCENT = Decimal("10.00")
HIGH_COMMISSION_RATE_PERCENT = Decimal("20.00")


def calculate_commission_breakdown(gross_amount_paise: int) -> dict:
    """
    Deterministically compute Nestly platform commission and owner share in integer paise.
    - <= ₹80,000 (8,000,000 paise): 10% across entire booking amount
    - >  ₹80,000 (8,000,000 paise): 20% across entire booking amount
    Guarantees commission_amount_paise + owner_share_paise == gross_amount_paise.
    """
    if not isinstance(gross_amount_paise, int) or isinstance(gross_amount_paise, bool):
        raise PaymentServiceError("Booking gross amount must be an integer in paise.")

    if gross_amount_paise <= 0:
        raise PaymentServiceError("Booking gross amount must be greater than zero.")

    if gross_amount_paise > HIGH_COMMISSION_THRESHOLD_PAISE:
        rate_bps = HIGH_COMMISSION_RATE_BPS
        rate_percent = HIGH_COMMISSION_RATE_PERCENT
    else:
        rate_bps = STANDARD_COMMISSION_RATE_BPS
        rate_percent = STANDARD_COMMISSION_RATE_PERCENT

    # Integer half-up rounding: floor((amount * rate_bps + 5000) / 10000)
    commission_amount_paise = (gross_amount_paise * rate_bps + 5000) // 10_000
    owner_share_paise = gross_amount_paise - commission_amount_paise

    if commission_amount_paise + owner_share_paise != gross_amount_paise:
        raise RuntimeError("Commission breakdown invariant violated.")

    return {
        "gross_amount_paise": gross_amount_paise,
        "rate_percent": rate_percent,
        "commission_amount_paise": commission_amount_paise,
        "owner_share_paise": owner_share_paise,
    }


def create_commission_record(*, booking, payment: Payment) -> CommissionRecord:
    """
    Create the immutable CommissionRecord for a confirmed booking.
    Must be invoked inside an active transaction holding a lock on `booking`.
    Idempotent if called repeatedly with the same fulfilling `payment`.
    """
    existing = (
        CommissionRecord.objects.select_for_update()
        .filter(booking=booking)
        .first()
    )
    if existing is not None:
        if existing.payment_id == payment.id:
            return existing
        raise PaymentStateConflictError(
            "Booking already has a commission record linked to a different fulfilling payment.",
            code="COMMISSION_ALREADY_EXISTS",
        )

    breakdown = calculate_commission_breakdown(int(booking.total_amount_paise))

    commission = CommissionRecord.objects.create(
        booking=booking,
        payment=payment,
        gross_amount_paise=breakdown["gross_amount_paise"],
        rate_percent=breakdown["rate_percent"],
        commission_amount_paise=breakdown["commission_amount_paise"],
        owner_share_paise=breakdown["owner_share_paise"],
        status=CommissionStatus.PENDING,
    )
    logger.info(
        "Created CommissionRecord id=%s for booking_id=%s (rate=%s%%).",
        commission.id,
        booking.id,
        commission.rate_percent,
    )
    return commission


def mark_commission_earned(
    commission_record: CommissionRecord,
    *,
    earned_at=None,
) -> CommissionRecord:
    """
    Transition a PENDING CommissionRecord to EARNED without mutating historical amounts.
    """
    locked = CommissionRecord.objects.select_for_update().get(pk=commission_record.pk)
    if locked.status == CommissionStatus.EARNED:
        return locked

    if locked.status == CommissionStatus.VOIDED:
        raise PaymentStateConflictError(
            "Cannot mark a voided commission record as earned.",
            code="COMMISSION_VOIDED",
        )

    locked.status = CommissionStatus.EARNED
    locked.earned_at = earned_at or timezone.now()
    locked.save(update_fields=["status", "earned_at"])
    return locked


def void_commission_for_fulfilling_payment(
    *,
    booking,
    refunded_payment: Payment,
    voided_at=None,
) -> CommissionRecord | None:
    """
    Transition a booking's CommissionRecord to VOIDED ONLY if `refunded_payment`
    is the payment that fulfilled the booking.
    Refunding an unrelated duplicate payment leaves the valid commission intact.
    """
    commission = (
        CommissionRecord.objects.select_for_update()
        .filter(booking=booking)
        .first()
    )
    if commission is None:
        return None

    if commission.payment_id != refunded_payment.id:
        logger.info(
            "Skipping commission void for booking_id=%s because refunded payment_id=%s "
            "is not fulfilling payment_id=%s.",
            booking.id,
            refunded_payment.id,
            commission.payment_id,
        )
        return commission

    if commission.status == CommissionStatus.VOIDED:
        return commission

    commission.status = CommissionStatus.VOIDED
    commission.voided_at = voided_at or timezone.now()
    commission.save(update_fields=["status", "voided_at"])
    logger.info(
        "Voided CommissionRecord id=%s for booking_id=%s.",
        commission.id,
        booking.id,
    )
    return commission
