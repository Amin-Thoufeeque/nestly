import logging
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.accounts.models import UserRole
from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services.hold_service import release_hold_locks
from apps.bookings.services.lockout_service import (
    record_checkout_failure,
    reset_checkout_failures,
)
from apps.payments.models import (
    CommissionRecord,
    Payment,
    PaymentOrder,
    PaymentOrderStatus,
    PaymentStatus,
    PaymentVerificationStatus,
    Refund,
    RefundReason,
)
from .commission_service import create_commission_record
from .exceptions import (
    PaymentNotFoundError,
    PaymentPermissionError,
    PaymentProviderValidationError,
    PaymentServiceError,
    PaymentSignatureInvalidError,
    PaymentStateConflictError,
)
from .razorpay_client import (
    fetch_order_payments,
    fetch_razorpay_payment,
    verify_checkout_signature,
)
from .refund_service import schedule_full_refund

logger = logging.getLogger(__name__)

_PAYMENT_STATUS_RANK = {
    PaymentStatus.PENDING: 0,
    PaymentStatus.FAILED: 1,
    PaymentStatus.AUTHORIZED: 2,
    PaymentStatus.CAPTURED: 3,
    PaymentStatus.REFUNDED: 4,
}


def _dispatch_confirmation_notification(booking_id: int) -> None:
    try:
        from apps.payments.tasks import send_booking_confirmation_notification_task

        send_booking_confirmation_notification_task.delay(booking_id)
    except Exception:
        logger.exception(
            "Unable to enqueue booking confirmation notification for booking_id=%s.",
            booking_id,
        )


def _map_remote_payment_status(remote_status: str) -> str:
    normalized = (remote_status or "").strip().lower()
    if normalized == "captured":
        return PaymentStatus.CAPTURED
    if normalized == "refunded":
        return PaymentStatus.REFUNDED
    if normalized == "authorized":
        return PaymentStatus.AUTHORIZED
    if normalized == "failed":
        return PaymentStatus.FAILED
    return PaymentStatus.PENDING


def _merge_monotonic_payment_status(current_status: str, incoming_status: str) -> str:
    """
    Prevent out-of-order callbacks/webhooks from downgrading CAPTURED or REFUNDED
    states (e.g. a delayed `payment.authorized` arriving after `payment.captured`).
    """
    current_rank = _PAYMENT_STATUS_RANK.get(current_status, 0)
    incoming_rank = _PAYMENT_STATUS_RANK.get(incoming_status, 0)
    if current_status in (PaymentStatus.CAPTURED, PaymentStatus.REFUNDED):
        return current_status if current_rank >= incoming_rank else incoming_status
    if current_status == PaymentStatus.AUTHORIZED and incoming_status == PaymentStatus.PENDING:
        return current_status
    return incoming_status


def finalize_payment_from_provider(
    *,
    order: PaymentOrder,
    provider_payment: dict[str, Any],
    razorpay_signature: str = "",
    verified_source: bool = True,
) -> dict[str, Any]:
    """
    Shared transactional payment finalization engine invoked by:
    - Guest checkout verification (`POST /api/payments/verify/`)
    - Verified Razorpay webhooks (`payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`)
    - Celery payment reconciliation tasks

    Guarantees:
    - Consistent locking order (`Booking` -> `PaymentOrder` -> `Payment` -> `CommissionRecord`)
    - AUTHORIZED payments remain pending capture and NEVER confirm a booking
    - Late captured payments do NOT resurrect expired bookings and receive LATE_PAYMENT refunds
    - Duplicate captured payments receive DUPLICATE_PAYMENT refunds without altering commission
    - Unfulfillable bookings receive BOOKING_UNFULFILLABLE refunds
    - Redis hold locks are released ONLY after database commit
    """
    rzp_payment_id = str(provider_payment.get("id") or "").strip()
    if not rzp_payment_id:
        raise PaymentProviderValidationError("Provider payment ID is missing.")

    remote_order_id = str(provider_payment.get("order_id") or "").strip()
    remote_amount = int(provider_payment.get("amount") or 0)
    remote_currency = str(provider_payment.get("currency") or "").upper()
    remote_status_raw = str(provider_payment.get("status") or "").lower()
    remote_method = str(provider_payment.get("method") or "")[:50]
    remote_fee = max(0, int(provider_payment.get("fee") or 0))
    remote_tax = max(0, int(provider_payment.get("tax") or 0))
    remote_error = str(
        provider_payment.get("error_description")
        or provider_payment.get("error_reason")
        or ""
    )[:500]

    mapped_status = _map_remote_payment_status(remote_status_raw)
    now = timezone.now()

    with transaction.atomic():
        # Always lock Booking first to stay deadlock-free with hold expiration & cancellation!
        booking = (
            Booking.objects.select_for_update()
            .select_related("guest")
            .get(pk=order.booking_id)
        )
        locked_order = PaymentOrder.objects.select_for_update().get(pk=order.pk)

        if not locked_order.razorpay_order_id or remote_order_id != locked_order.razorpay_order_id:
            raise PaymentProviderValidationError(
                "Provider payment does not belong to the expected Razorpay order.",
                code="PAYMENT_ORDER_MISMATCH",
            )

        payment = (
            Payment.objects.select_for_update()
            .filter(razorpay_payment_id=rzp_payment_id)
            .first()
        )

        if payment is None:
            payment = Payment(
                order=locked_order,
                razorpay_payment_id=rzp_payment_id,
                amount_paise=max(1, remote_amount),
            )
        elif payment.order_id != locked_order.id:
            raise PaymentProviderValidationError(
                "Payment record is already bound to a different order.",
                code="PAYMENT_ORDER_CONFLICT",
            )

        next_status = _merge_monotonic_payment_status(payment.status, mapped_status)
        payment.status = next_status
        payment.amount_paise = max(1, remote_amount)
        if remote_method:
            payment.method = remote_method
        if remote_fee:
            payment.gateway_fee_paise = remote_fee
        if remote_tax:
            payment.gateway_tax_paise = remote_tax
        if razorpay_signature and not payment.razorpay_signature:
            payment.razorpay_signature = razorpay_signature[:255]

        amount_matches = (
            remote_amount == int(booking.total_amount_paise)
            and remote_amount == int(locked_order.amount_paise)
            and remote_currency == "INR"
        )

        if not amount_matches:
            if payment.verification_status != PaymentVerificationStatus.VERIFIED:
                payment.verification_status = PaymentVerificationStatus.FAILED
            payment.failure_reason = (
                "Payment amount or currency does not match booking snapshot."
            )
        elif verified_source:
            payment.verification_status = PaymentVerificationStatus.VERIFIED
            payment.verified_at = payment.verified_at or now

        if next_status == PaymentStatus.AUTHORIZED:
            payment.authorized_at = payment.authorized_at or now
        elif next_status in (PaymentStatus.CAPTURED, PaymentStatus.REFUNDED):
            payment.authorized_at = payment.authorized_at or now
            payment.captured_at = payment.captured_at or now
        elif next_status == PaymentStatus.FAILED and remote_error:
            payment.failure_reason = remote_error

        payment.save()

        # 1. Tampered amount/currency handling
        if not amount_matches:
            refund = None
            if next_status == PaymentStatus.CAPTURED:
                refund = schedule_full_refund(
                    payment=payment,
                    reason=RefundReason.BOOKING_UNFULFILLABLE,
                    requested_at=now,
                )
            return {
                "outcome": "AMOUNT_MISMATCH",
                "booking": booking,
                "payment": payment,
                "refund": refund,
            }

        # 2. Failed attempt: preserve HOLD and do not penalize CheckoutLockout
        if next_status == PaymentStatus.FAILED:
            if locked_order.status == PaymentOrderStatus.CREATED:
                locked_order.status = PaymentOrderStatus.ATTEMPTED
                locked_order.save(update_fields=["status", "updated_at"])
            return {
                "outcome": "PAYMENT_FAILED",
                "booking": booking,
                "payment": payment,
                "refund": None,
            }

        # 3. Authorized / Pending capture: do NOT confirm booking yet
        if next_status in (PaymentStatus.PENDING, PaymentStatus.AUTHORIZED):
            if locked_order.status == PaymentOrderStatus.CREATED:
                locked_order.status = PaymentOrderStatus.ATTEMPTED
                locked_order.save(update_fields=["status", "updated_at"])
            return {
                "outcome": "PAYMENT_PENDING_CAPTURE",
                "booking": booking,
                "payment": payment,
                "refund": None,
            }

        # 4. Captured (or already Refunded) payment finalization
        if locked_order.status != PaymentOrderStatus.PAID:
            locked_order.status = PaymentOrderStatus.PAID
            locked_order.save(update_fields=["status", "updated_at"])

        existing_commission = (
            CommissionRecord.objects.select_for_update()
            .filter(booking=booking)
            .first()
        )

        # 4a. Idempotent replay of the fulfilling payment itself
        if (
            existing_commission is not None
            and existing_commission.payment_id == payment.id
        ):
            existing_refund = Refund.objects.filter(payment=payment).first()
            return {
                "outcome": "CONFIRMED",
                "booking": booking,
                "payment": payment,
                "refund": existing_refund,
            }

        # 4b. Duplicate captured payment (booking already fulfilled by another payment)
        if (
            existing_commission is not None
            and existing_commission.payment_id != payment.id
        ):
            refund = schedule_full_refund(
                payment=payment,
                reason=RefundReason.DUPLICATE_PAYMENT,
                requested_at=now,
            )
            return {
                "outcome": "DUPLICATE_PAYMENT_REFUNDED",
                "booking": booking,
                "payment": payment,
                "refund": refund,
            }

        # 4c. Eligible active HOLD -> confirm booking!
        if booking.status == BookingStatus.HOLD and booking.hold_expires_at > now:
            try:
                with transaction.atomic():
                    booking.status = BookingStatus.CONFIRMED
                    booking.confirmed_at = now
                    booking.save(
                        update_fields=["status", "confirmed_at", "updated_at"]
                    )
            except IntegrityError:
                logger.error(
                    "Overlap exclusion constraint prevented confirmation for booking_id=%s.",
                    booking.id,
                )
                refund = schedule_full_refund(
                    payment=payment,
                    reason=RefundReason.BOOKING_UNFULFILLABLE,
                    requested_at=now,
                )
                return {
                    "outcome": "BOOKING_UNFULFILLABLE_REFUNDED",
                    "booking": booking,
                    "payment": payment,
                    "refund": refund,
                }

            create_commission_record(booking=booking, payment=payment)
            reset_checkout_failures(booking.guest)

            transaction.on_commit(
                lambda p_id=booking.property_id,
                c_in=booking.check_in_date,
                c_out=booking.check_out_date,
                tok=str(booking.hold_token),
                b_id=booking.id: (
                    release_hold_locks(
                        property_id=p_id,
                        check_in_date=c_in,
                        check_out_date=c_out,
                        hold_token=tok,
                    ),
                    _dispatch_confirmation_notification(b_id),
                )
            )
            return {
                "outcome": "CONFIRMED",
                "booking": booking,
                "payment": payment,
                "refund": None,
            }

        # 4d. Late captured payment (hold already expired in DB or overdue right now)
        if booking.status == BookingStatus.EXPIRED or (
            booking.status == BookingStatus.HOLD and booking.hold_expires_at <= now
        ):
            if booking.status == BookingStatus.HOLD:
                booking.status = BookingStatus.EXPIRED
                booking.expired_at = now
                booking.save(update_fields=["status", "expired_at", "updated_at"])
                record_checkout_failure(booking.guest)
                transaction.on_commit(
                    lambda p_id=booking.property_id,
                    c_in=booking.check_in_date,
                    c_out=booking.check_out_date,
                    tok=str(booking.hold_token): release_hold_locks(
                        property_id=p_id,
                        check_in_date=c_in,
                        check_out_date=c_out,
                        hold_token=tok,
                    )
                )

            refund = schedule_full_refund(
                payment=payment,
                reason=RefundReason.LATE_PAYMENT,
                requested_at=now,
            )
            return {
                "outcome": "LATE_PAYMENT_REFUNDED",
                "booking": booking,
                "payment": payment,
                "refund": refund,
            }

        # 4e. Any other non-hold booking state (e.g. guest cancelled hold before capture)
        refund = schedule_full_refund(
            payment=payment,
            reason=RefundReason.BOOKING_UNFULFILLABLE,
            requested_at=now,
        )
        return {
            "outcome": "BOOKING_UNFULFILLABLE_REFUNDED",
            "booking": booking,
            "payment": payment,
            "refund": refund,
        }


def verify_checkout_payment(
    *,
    booking_id: int,
    razorpay_order_id: str,
    razorpay_payment_id: str,
    razorpay_signature: str,
    user,
) -> dict[str, Any]:
    """
    Verify a Razorpay Checkout callback from the authenticated booking guest:
    1. Validate guest ownership.
    2. Look up the backend-persisted PaymentOrder for this booking.
    3. Cryptographically verify the checkout signature against the backend order ID.
    4. Fetch authoritative payment details from Razorpay.
    5. Run the shared `finalize_payment_from_provider` transaction.
    """
    if not user or not user.is_authenticated:
        raise PaymentPermissionError("Authentication is required.")

    booking = Booking.objects.filter(id=booking_id).first()
    if booking is None:
        raise PaymentNotFoundError("Booking not found.")

    if booking.guest_id != user.id:
        raise PaymentPermissionError(
            "Only the guest who owns this booking can verify its payment."
        )

    order = PaymentOrder.objects.filter(
        booking_id=booking.id,
        razorpay_order_id=razorpay_order_id,
    ).first()
    if order is None or not order.razorpay_order_id:
        raise PaymentProviderValidationError(
            "Provided Razorpay order ID does not match this booking.",
            code="INVALID_PAYMENT_ORDER",
        )

    # Always verify HMAC signature using `order.razorpay_order_id` stored in backend.
    try:
        verify_checkout_signature(
            razorpay_order_id=order.razorpay_order_id,
            razorpay_payment_id=razorpay_payment_id,
            razorpay_signature=razorpay_signature,
        )
    except PaymentSignatureInvalidError:
        with transaction.atomic():
            existing_payment = (
                Payment.objects.select_for_update()
                .filter(order=order, razorpay_payment_id=razorpay_payment_id)
                .first()
            )
            if (
                existing_payment is not None
                and existing_payment.verification_status
                != PaymentVerificationStatus.VERIFIED
            ):
                existing_payment.verification_status = PaymentVerificationStatus.FAILED
                existing_payment.failure_reason = "Invalid checkout signature."
                existing_payment.save(
                    update_fields=[
                        "verification_status",
                        "failure_reason",
                        "updated_at",
                    ]
                )
        raise

    # Fetch authoritative payment state directly from Razorpay (outside DB transaction).
    provider_payment = fetch_razorpay_payment(razorpay_payment_id)

    result = finalize_payment_from_provider(
        order=order,
        provider_payment=provider_payment,
        razorpay_signature=razorpay_signature,
        verified_source=True,
    )

    outcome = result["outcome"]
    if outcome == "AMOUNT_MISMATCH":
        raise PaymentProviderValidationError(
            "Verified payment amount or currency did not match the booking snapshot.",
            code="PAYMENT_AMOUNT_MISMATCH",
        )

    if outcome == "PAYMENT_FAILED":
        raise PaymentStateConflictError(
            "Payment attempt failed. You may retry while your booking hold remains active.",
            code="PAYMENT_FAILED",
        )

    if outcome == "LATE_PAYMENT_REFUNDED":
        raise PaymentStateConflictError(
            "Your booking hold expired before payment was captured. A full automatic refund has been initiated.",
            code="LATE_PAYMENT_REFUND_INITIATED",
        )

    if outcome == "BOOKING_UNFULFILLABLE_REFUNDED":
        raise PaymentStateConflictError(
            "This booking could no longer be fulfilled. A full automatic refund has been initiated.",
            code="BOOKING_UNFULFILLABLE_REFUND_INITIATED",
        )

    return result


def reconcile_order_payments(order: PaymentOrder) -> int:
    """
    Fetch all payments for a Razorpay order and run shared finalization on each.
    Used by Celery reconciliation when callbacks or webhooks are delayed/lost.
    """
    if not order.razorpay_order_id:
        return 0

    try:
        items = fetch_order_payments(order.razorpay_order_id)
    except PaymentServiceError as exc:
        logger.warning(
            "Unable to fetch payments for order_id=%s during reconciliation: %s",
            order.id,
            exc,
        )
        return 0

    processed = 0
    for item in items:
        try:
            finalize_payment_from_provider(
                order=order,
                provider_payment=item,
                verified_source=True,
            )
            processed += 1
        except PaymentServiceError as exc:
            logger.warning(
                "Payment reconciliation skipped item on order_id=%s: %s",
                order.id,
                exc,
            )
    return processed


def reconcile_single_payment(payment_id: int) -> Payment | None:
    """Reconcile an AUTHORIZED or PENDING Payment directly with Razorpay."""
    payment = (
        Payment.objects.select_related("order")
        .filter(id=payment_id)
        .first()
    )
    if payment is None or not payment.order.razorpay_order_id:
        return None

    try:
        provider_payment = fetch_razorpay_payment(payment.razorpay_payment_id)
    except PaymentServiceError as exc:
        logger.warning(
            "Single payment reconciliation deferred for payment_id=%s: %s",
            payment_id,
            exc,
        )
        return None

    result = finalize_payment_from_provider(
        order=payment.order,
        provider_payment=provider_payment,
        verified_source=True,
    )
    return result["payment"]


def get_booking_payment_status(*, booking_id: int, user) -> dict[str, Any]:
    """
    Return authoritative booking, payment, verification, refund, and retry status
    for `GET /api/payments/bookings/<booking_id>/`.
    Restricted to the booking guest, property owner, or admin.
    """
    if not user or not user.is_authenticated:
        raise PaymentPermissionError("Authentication is required.")

    booking = (
        Booking.objects.select_related("property", "guest", "owner")
        .filter(id=booking_id)
        .first()
    )
    if booking is None:
        raise PaymentNotFoundError("Booking not found.")

    is_authorized = (
        booking.guest_id == user.id
        or booking.owner_id == user.id
        or (user.role == UserRole.ADMIN and user.is_active)
    )
    if not is_authorized:
        raise PaymentPermissionError("You do not have access to this booking's payment status.")

    now = timezone.now()

    # Prefer the fulfilling commission payment if confirmed, else latest payment attempt.
    commission = (
        CommissionRecord.objects.select_related("payment")
        .filter(booking=booking)
        .first()
    )
    if commission is not None:
        primary_payment = commission.payment
    else:
        primary_payment = (
            Payment.objects.filter(order__booking=booking)
            .order_by("-created_at")
            .first()
        )

    latest_refund = None
    if primary_payment is not None:
        latest_refund = Refund.objects.filter(payment=primary_payment).first()
    if latest_refund is None:
        latest_refund = (
            Refund.objects.filter(payment__order__booking=booking)
            .order_by("-created_at")
            .first()
        )

    effective_booking_status = booking.status
    if booking.status == BookingStatus.HOLD and booking.hold_expires_at <= now:
        effective_booking_status = BookingStatus.EXPIRED

    has_pending_capture = Payment.objects.filter(
        order__booking=booking,
        status=PaymentStatus.AUTHORIZED,
    ).exists()

    can_retry_payment = (
        booking.guest_id == user.id
        and effective_booking_status == BookingStatus.HOLD
        and booking.hold_expires_at > now
        and not has_pending_capture
        and commission is None
    )

    return {
        "booking_id": booking.id,
        "property_id": booking.property_id,
        "property_title": booking.property_title_snapshot,
        "check_in_date": booking.check_in_date,
        "check_out_date": booking.check_out_date,
        "nights": booking.nights,
        "guest_count": booking.guest_count,
        "booking_status": effective_booking_status,
        "payment_status": primary_payment.status if primary_payment else None,
        "verification_status": (
            primary_payment.verification_status if primary_payment else None
        ),
        "razorpay_payment_id": (
            primary_payment.razorpay_payment_id if primary_payment else None
        ),
        "refund_status": latest_refund.status if latest_refund else None,
        "refund_reason": latest_refund.reason if latest_refund else None,
        "refund_eligible": booking.refund_eligible,
        "amount_paise": int(booking.total_amount_paise),
        "currency": "INR",
        "hold_expires_at": booking.hold_expires_at,
        "confirmed_at": booking.confirmed_at,
        "cancelled_at": booking.cancelled_at,
        "can_retry_payment": can_retry_payment,
    }
