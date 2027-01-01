import logging
from datetime import date, datetime, time, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from django.db import transaction
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services.exceptions import (
    BookingNotFoundError,
    BookingPermissionError,
    InvalidBookingStateError,
)
from apps.bookings.services.hold_service import release_hold_locks
from apps.bookings.services.lockout_service import record_checkout_failure
from apps.payments.models import (
    CommissionRecord,
    CommissionStatus,
    Payment,
    PaymentStatus,
    Refund,
    RefundReason,
    RefundStatus,
)
from .commission_service import (
    mark_commission_earned,
    void_commission_for_fulfilling_payment,
)
from .exceptions import (
    PaymentGatewayTimeoutError,
    PaymentGatewayUnavailableError,
    PaymentProviderValidationError,
    PaymentServiceError,
)
from .razorpay_client import (
    create_razorpay_refund,
    fetch_payment_refunds,
    fetch_razorpay_refund,
)
from .reversal_service import handle_transfer_on_commission_voided

logger = logging.getLogger(__name__)

IST = ZoneInfo("Asia/Kolkata")
CHECK_IN_TIME_IST = time(10, 0, 0)
CHECK_OUT_TIME_IST = time(11, 0, 0)
FULL_REFUND_CUTOFF = timedelta(hours=72)

REFUND_IN_FLIGHT_WINDOW = timedelta(seconds=30)
MAX_REFUND_ATTEMPTS = 8


def _dispatch_refund_task(refund_id: int) -> None:
    try:
        from apps.payments.tasks import process_refund_task

        process_refund_task.delay(refund_id)
    except Exception:
        logger.exception(
            "Unable to enqueue process_refund_task for refund_id=%s; Beat will recover.",
            refund_id,
        )


def get_check_in_datetime_ist(check_in_date: date) -> datetime:
    """Return timezone-aware check-in datetime at 10:00 AM Asia/Kolkata."""
    return datetime.combine(check_in_date, CHECK_IN_TIME_IST, tzinfo=IST)


def get_check_out_datetime_ist(check_out_date: date) -> datetime:
    """Return timezone-aware check-out datetime at 11:00 AM Asia/Kolkata."""
    return datetime.combine(check_out_date, CHECK_OUT_TIME_IST, tzinfo=IST)


def is_cancellation_refundable(*, check_in_date: date, cancelled_at: datetime) -> bool:
    """
    Guest cancellation >= 72 hours before 10:00 AM IST check-in receives a full refund.
    Exact 72 hours qualifies for a full refund; < 72 hours receives no refund.
    """
    if timezone.is_naive(cancelled_at):
        raise ValueError("cancelled_at must be timezone-aware.")

    check_in_dt = get_check_in_datetime_ist(check_in_date)
    cancelled_ist = cancelled_at.astimezone(IST)
    return (check_in_dt - cancelled_ist) >= FULL_REFUND_CUTOFF


def schedule_full_refund(
    *,
    payment: Payment,
    reason: str,
    requested_at: datetime | None = None,
    dispatch_async: bool = True,
) -> Refund:
    """
    Idempotently create a PENDING full Refund for `payment`.
    Must be invoked inside an active transaction.atomic().
    - Voids CommissionRecord ONLY if `payment` is the booking's fulfilling payment.
    - Cancels pending OwnerTransfer or schedules TransferReversal if already transferred.
    """
    now = requested_at or timezone.now()
    locked_payment = (
        Payment.objects.select_for_update()
        .select_related("order__booking")
        .get(pk=payment.pk)
    )

    existing = (
        Refund.objects.select_for_update()
        .filter(payment=locked_payment)
        .first()
    )
    if existing is not None:
        return existing

    refund = Refund.objects.create(
        payment=locked_payment,
        amount_paise=locked_payment.amount_paise,
        reason=reason,
        status=RefundStatus.PENDING,
        idempotency_key=f"rzp_refund_pay_{locked_payment.id}",
        requested_at=now,
    )

    booking = locked_payment.order.booking
    commission = void_commission_for_fulfilling_payment(
        booking=booking,
        refunded_payment=locked_payment,
        voided_at=now,
    )
    if (
        commission is not None
        and commission.payment_id == locked_payment.id
        and commission.status == CommissionStatus.VOIDED
    ):
        handle_transfer_on_commission_voided(
            commission_record=commission,
            refund=refund,
        )

    if dispatch_async:
        transaction.on_commit(lambda r_id=refund.id: _dispatch_refund_task(r_id))

    logger.info(
        "Created Refund id=%s (reason=%s) for payment_id=%s booking_id=%s.",
        refund.id,
        reason,
        locked_payment.id,
        booking.id,
    )
    return refund


def cancel_booking_with_refund_policy(
    *,
    booking_id: int,
    user,
    cancelled_at: datetime | None = None,
) -> tuple[Booking, Refund | None]:
    """
    Unified cancellation workflow for both HOLD and CONFIRMED bookings:
    - HOLD: cancels hold, increments CheckoutLockout, releases Redis locks on commit.
    - CONFIRMED: does NOT increment CheckoutLockout; evaluates 72-hour before 10 AM IST
      refund cutoff; schedules full refund + voids commission if eligible, or retains
      commission (EARNED) and schedules owner settlement eligibility if non-refundable.
    - CANCELLED: idempotent return.
    """
    if not user or not user.is_authenticated:
        raise BookingPermissionError("Authentication is required.")

    now = cancelled_at or timezone.now()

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
            existing_refund = (
                Refund.objects.filter(payment__order__booking=booking)
                .order_by("-created_at")
                .first()
            )
            return booking, existing_refund

        # 1. Active HOLD cancellation
        if booking.status == BookingStatus.HOLD:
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
            return booking, None

        # 2. CONFIRMED booking cancellation
        if booking.status == BookingStatus.CONFIRMED:
            check_out_dt = get_check_out_datetime_ist(booking.check_out_date)
            if now >= check_out_dt:
                raise InvalidBookingStateError(
                    "Stays past their check-out time cannot be cancelled."
                )

            refundable = is_cancellation_refundable(
                check_in_date=booking.check_in_date,
                cancelled_at=now,
            )
            booking.status = BookingStatus.CANCELLED
            booking.cancelled_at = now
            booking.refund_eligible = refundable
            booking.save(
                update_fields=[
                    "status",
                    "cancelled_at",
                    "refund_eligible",
                    "updated_at",
                ]
            )

            commission = (
                CommissionRecord.objects.select_for_update()
                .select_related("payment")
                .filter(booking=booking)
                .first()
            )

            if refundable:
                refund = None
                if commission is not None:
                    refund = schedule_full_refund(
                        payment=commission.payment,
                        reason=RefundReason.GUEST_CANCELLATION,
                        requested_at=now,
                    )
                else:
                    captured_payment = (
                        Payment.objects.select_for_update()
                        .filter(
                            order__booking=booking,
                            status=PaymentStatus.CAPTURED,
                        )
                        .first()
                    )
                    if captured_payment is not None:
                        refund = schedule_full_refund(
                            payment=captured_payment,
                            reason=RefundReason.GUEST_CANCELLATION,
                            requested_at=now,
                        )
                return booking, refund

            # Non-refundable cancellation: retain platform commission and owner earnings.
            if commission is not None and commission.status == CommissionStatus.PENDING:
                earned_commission = mark_commission_earned(commission, earned_at=now)
                from .transfer_service import ensure_owner_transfer_scheduled

                ensure_owner_transfer_scheduled(
                    commission_record=earned_commission,
                    eligible_at=get_check_out_datetime_ist(booking.check_out_date),
                )

            return booking, None

        raise InvalidBookingStateError(
            f"Booking in status '{booking.status}' cannot be cancelled."
        )


def _compute_refund_backoff(attempt_count: int) -> timedelta:
    seconds = min(3600, 30 * (2 ** min(max(attempt_count - 1, 0), 7)))
    return timedelta(seconds=seconds)


def _match_existing_provider_refund(
    items: list[dict[str, Any]],
    refund: Refund,
) -> dict[str, Any] | None:
    for item in items:
        notes = item.get("notes") or {}
        if (
            notes.get("idempotency_key") == refund.idempotency_key
            or str(notes.get("refund_id")) == str(refund.id)
            or item.get("receipt") == refund.idempotency_key[:40]
        ):
            return item

    for item in items:
        if int(item.get("amount", 0)) == int(refund.amount_paise):
            return item

    return None


def apply_provider_refund_state(
    *,
    refund_id: int,
    provider_refund: dict[str, Any],
) -> Refund:
    """
    Transactionally synchronize local Refund and Payment status from a verified
    Razorpay refund payload (used by process_refund, reconciliation, and webhooks).
    Marks Refund PROCESSED and Payment REFUNDED ONLY when provider status == 'processed'.
    """
    now = timezone.now()
    rzp_refund_id = str(provider_refund.get("id") or "").strip()
    remote_status = str(provider_refund.get("status") or "").lower()

    with transaction.atomic():
        locked_refund = (
            Refund.objects.select_for_update()
            .select_related("payment")
            .get(pk=refund_id)
        )
        locked_payment = Payment.objects.select_for_update().get(
            pk=locked_refund.payment_id
        )

        if rzp_refund_id and not locked_refund.razorpay_refund_id:
            locked_refund.razorpay_refund_id = rzp_refund_id

        if remote_status == "processed":
            locked_refund.status = RefundStatus.PROCESSED
            locked_refund.processed_at = locked_refund.processed_at or now
            locked_refund.next_retry_at = None
            locked_refund.failure_reason = ""
            locked_refund.save(
                update_fields=[
                    "razorpay_refund_id",
                    "status",
                    "processed_at",
                    "next_retry_at",
                    "failure_reason",
                    "updated_at",
                ]
            )

            if locked_payment.status != PaymentStatus.REFUNDED:
                locked_payment.status = PaymentStatus.REFUNDED
                locked_payment.save(update_fields=["status", "updated_at"])

            return locked_refund

        if remote_status == "failed":
            if locked_refund.status != RefundStatus.PROCESSED:
                locked_refund.status = RefundStatus.FAILED
                locked_refund.next_retry_at = None
                locked_refund.failure_reason = "Provider marked refund as failed."
                locked_refund.save(
                    update_fields=[
                        "razorpay_refund_id",
                        "status",
                        "next_retry_at",
                        "failure_reason",
                        "updated_at",
                    ]
                )
            return locked_refund

        # "pending" or "created" on Razorpay: keep PROCESSING until confirmed processed.
        if locked_refund.status != RefundStatus.PROCESSED:
            locked_refund.status = RefundStatus.PROCESSING
            locked_refund.next_retry_at = now + timedelta(minutes=2)
            locked_refund.failure_reason = ""
            locked_refund.save(
                update_fields=[
                    "razorpay_refund_id",
                    "status",
                    "next_retry_at",
                    "failure_reason",
                    "updated_at",
                ]
            )
        return locked_refund


def process_refund(
    refund_id: int,
    *,
    force_reconcile: bool = False,
) -> Refund | None:
    """
    Submit or reconcile a Refund against Razorpay Refund APIs.
    - Never holds a DB transaction during external API calls.
    - Always reconciles existing Razorpay refunds before submitting after any
      prior attempt or ambiguous network timeout.
    """
    now = timezone.now()
    with transaction.atomic():
        refund = (
            Refund.objects.select_for_update(skip_locked=True)
            .select_related("payment")
            .filter(id=refund_id)
            .first()
        )
        if refund is None:
            return None

        if refund.status == RefundStatus.PROCESSED:
            return refund

        if refund.status == RefundStatus.FAILED and not force_reconcile:
            return refund

        if (
            not force_reconcile
            and refund.next_retry_at is not None
            and refund.next_retry_at > now
        ):
            return refund

        if (
            not force_reconcile
            and refund.status == RefundStatus.PROCESSING
            and refund.last_attempt_at is not None
            and (now - refund.last_attempt_at) < REFUND_IN_FLIGHT_WINDOW
        ):
            return refund

        must_reconcile_first = (
            refund.attempt_count > 0
            or refund.status == RefundStatus.PROCESSING
            or bool(refund.razorpay_refund_id)
        )
        rzp_refund_id = refund.razorpay_refund_id
        rzp_payment_id = refund.payment.razorpay_payment_id
        amount_paise = int(refund.amount_paise)
        idempotency_key = refund.idempotency_key
        reason = refund.reason

        refund.status = RefundStatus.PROCESSING
        refund.attempt_count += 1
        refund.last_attempt_at = now
        refund.save(
            update_fields=[
                "status",
                "attempt_count",
                "last_attempt_at",
                "updated_at",
            ]
        )
        attempt_no = refund.attempt_count

    provider_refund: dict[str, Any] | None = None

    try:
        if rzp_refund_id:
            provider_refund = fetch_razorpay_refund(rzp_refund_id)
        elif must_reconcile_first:
            snapshot = Refund.objects.get(pk=refund_id)
            existing_refunds = fetch_payment_refunds(rzp_payment_id)
            provider_refund = _match_existing_provider_refund(existing_refunds, snapshot)

        if provider_refund is None:
            provider_refund = create_razorpay_refund(
                razorpay_payment_id=rzp_payment_id,
                amount_paise=amount_paise,
                receipt_or_key=idempotency_key,
                notes={
                    "refund_id": str(refund_id),
                    "idempotency_key": idempotency_key,
                    "reason": reason,
                },
            )
    except (PaymentGatewayTimeoutError, PaymentGatewayUnavailableError) as exc:
        retry_at = timezone.now() + _compute_refund_backoff(attempt_no)
        with transaction.atomic():
            locked = Refund.objects.select_for_update().get(pk=refund_id)
            if locked.status != RefundStatus.PROCESSED:
                # Keep status=PROCESSING so next attempt reconciles before submitting!
                locked.status = RefundStatus.PROCESSING
                locked.next_retry_at = retry_at
                locked.failure_reason = (
                    f"Ambiguous gateway failure; reconciliation required: {exc.message}"
                )[:500]
                locked.save(
                    update_fields=[
                        "status",
                        "next_retry_at",
                        "failure_reason",
                        "updated_at",
                    ]
                )
        return None
    except PaymentProviderValidationError as exc:
        # Before marking FAILED, check if provider rejected because payment is ALREADY refunded!
        recovered = None
        try:
            snapshot = Refund.objects.get(pk=refund_id)
            existing_refunds = fetch_payment_refunds(rzp_payment_id)
            recovered = _match_existing_provider_refund(existing_refunds, snapshot)
        except PaymentServiceError:
            recovered = None

        if recovered is not None:
            return apply_provider_refund_state(
                refund_id=refund_id,
                provider_refund=recovered,
            )

        with transaction.atomic():
            locked = Refund.objects.select_for_update().get(pk=refund_id)
            if locked.status != RefundStatus.PROCESSED:
                if attempt_no >= MAX_REFUND_ATTEMPTS:
                    locked.status = RefundStatus.FAILED
                    locked.next_retry_at = None
                else:
                    locked.next_retry_at = timezone.now() + _compute_refund_backoff(
                        attempt_no
                    )
                locked.failure_reason = exc.message[:500]
                locked.save(
                    update_fields=[
                        "status",
                        "next_retry_at",
                        "failure_reason",
                        "updated_at",
                    ]
                )
        return None

    return apply_provider_refund_state(
        refund_id=refund_id,
        provider_refund=provider_refund,
    )
