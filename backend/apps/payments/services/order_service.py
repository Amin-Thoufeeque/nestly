import logging
from datetime import timedelta
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.accounts.models import UserRole
from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services.hold_service import release_hold_locks
from apps.bookings.services.lockout_service import record_checkout_failure
from apps.payments.models import PaymentOrder, PaymentOrderStatus
from .exceptions import (
    PaymentGatewayTimeoutError,
    PaymentGatewayUnavailableError,
    PaymentNotFoundError,
    PaymentPermissionError,
    PaymentProviderValidationError,
    PaymentServiceError,
    PaymentStateConflictError,
)
from .razorpay_client import (
    create_razorpay_order,
    fetch_razorpay_order,
    fetch_razorpay_orders_by_receipt,
    get_public_razorpay_key_id,
)

logger = logging.getLogger(__name__)

# Guard window preventing concurrent external order-creation calls on the same booking.
ORDER_IN_FLIGHT_WINDOW = timedelta(seconds=15)
MAX_ORDER_ATTEMPTS = 5


def _validate_guest_user(user) -> None:
    if not user or not user.is_authenticated:
        raise PaymentPermissionError("Authentication is required to initiate payment.")

    if not user.is_active or user.is_blocked:
        raise PaymentPermissionError("Your account is inactive or blocked.")

    if user.role != UserRole.GUEST:
        raise PaymentPermissionError("Only guest accounts can initiate booking payments.")


def _expire_overdue_booking_in_tx(booking: Booking, now) -> None:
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


def _build_order_checkout_payload(order: PaymentOrder, booking: Booking) -> dict[str, Any]:
    return {
        "booking_id": booking.id,
        "razorpay_order_id": order.razorpay_order_id,
        "razorpay_key_id": get_public_razorpay_key_id(),
        "amount": int(order.amount_paise),
        "currency": "INR",
        "hold_expires_at": booking.hold_expires_at,
    }


def _reconcile_remote_order_by_receipt(order: PaymentOrder) -> dict[str, Any] | None:
    """
    Query Razorpay orders by receipt to determine whether a previously timed-out
    order creation actually succeeded upstream.
    """
    matches = fetch_razorpay_orders_by_receipt(order.receipt)
    for item in matches:
        if (
            item.get("receipt") == order.receipt
            and int(item.get("amount", 0)) == int(order.amount_paise)
            and str(item.get("currency", "")).upper() == "INR"
        ):
            return item
    return None


def create_or_reuse_payment_order(
    *,
    booking_id: int,
    user,
    cancellation_policy_accepted: bool | None = None,
) -> dict[str, Any]:
    """
    Create or reuse a Razorpay Order for an active HOLD booking.
    - Persists local PaymentOrder before calling Razorpay.
    - Never holds a DB transaction open across external network requests.
    - Reconciles uncertain timed-out orders by receipt before creating new ones.
    """
    _validate_guest_user(user)
    key_id = get_public_razorpay_key_id()

    now = timezone.now()
    needs_reconciliation = False
    order_to_process: PaymentOrder | None = None
    booking_notes: dict[str, str] = {}

    # --------------------------------------------------
    # Phase 1: Short DB transaction to validate & claim
    # --------------------------------------------------
    with transaction.atomic():
        booking = (
            Booking.objects.select_for_update()
            .select_related("guest")
            .filter(id=booking_id)
            .first()
        )
        if booking is None:
            raise PaymentNotFoundError("Booking not found.")

        if booking.guest_id != user.id:
            raise PaymentPermissionError(
                "Only the guest who owns the booking can initiate its payment."
            )

        if booking.status == BookingStatus.CONFIRMED:
            raise PaymentStateConflictError(
                "This booking is already confirmed.",
                code="BOOKING_ALREADY_CONFIRMED",
            )

        if booking.status != BookingStatus.HOLD:
            raise PaymentStateConflictError(
                f"Booking is not eligible for payment in status '{booking.status}'.",
                code="BOOKING_NOT_ON_HOLD",
            )

        if booking.hold_expires_at <= now:
            _expire_overdue_booking_in_tx(booking, now)
            raise PaymentStateConflictError(
                "Your 15-minute booking hold has expired. Please start a new reservation.",
                code="BOOKING_HOLD_EXPIRED",
            )

        if booking.cancellation_policy_accepted_at is None:
            if cancellation_policy_accepted is True:
                booking.cancellation_policy_accepted_at = now
                booking.save(
                    update_fields=["cancellation_policy_accepted_at", "updated_at"]
                )
            else:
                raise PaymentServiceError(
                    "You must accept the cancellation policy before proceeding to payment.",
                    code="CANCELLATION_POLICY_REQUIRED",
                )

        amount_paise = int(booking.total_amount_paise)
        expected_amount_paise = int(booking.nightly_price_paise) * int(booking.nights)
        if amount_paise <= 0 or amount_paise != expected_amount_paise:
            raise PaymentServiceError(
                "Booking price snapshot is invalid.",
                code="INVALID_BOOKING_AMOUNT",
            )

        existing_orders = list(
            PaymentOrder.objects.select_for_update()
            .filter(booking=booking)
            .order_by("-created_at")
        )

        for existing in existing_orders:
            if existing.status == PaymentOrderStatus.PAID:
                raise PaymentStateConflictError(
                    "Payment has already been completed for this booking.",
                    code="ORDER_ALREADY_PAID",
                )

        # Reuse existing usable Razorpay order
        for existing in existing_orders:
            if (
                existing.status
                in (PaymentOrderStatus.CREATED, PaymentOrderStatus.ATTEMPTED)
                and existing.razorpay_order_id
                and int(existing.amount_paise) == amount_paise
            ):
                return {
                    "booking_id": booking.id,
                    "razorpay_order_id": existing.razorpay_order_id,
                    "razorpay_key_id": key_id,
                    "amount": int(existing.amount_paise),
                    "currency": "INR",
                    "hold_expires_at": booking.hold_expires_at,
                }

        # Check for an in-flight or previously timed-out PENDING order
        pending_order = next(
            (o for o in existing_orders if o.status == PaymentOrderStatus.PENDING),
            None,
        )

        if pending_order is not None:
            if pending_order.razorpay_order_id:
                pending_order.status = PaymentOrderStatus.CREATED
                pending_order.failure_reason = ""
                pending_order.save(
                    update_fields=["status", "failure_reason", "updated_at"]
                )
                return _build_order_checkout_payload(pending_order, booking)

            is_actively_in_flight = (
                pending_order.last_attempt_at is not None
                and (now - pending_order.last_attempt_at) < ORDER_IN_FLIGHT_WINDOW
                and not pending_order.failure_reason
            )
            if is_actively_in_flight:
                raise PaymentStateConflictError(
                    "Payment order creation is already in progress. Please wait a moment.",
                    code="ORDER_CREATION_IN_PROGRESS",
                )

            pending_order.attempt_count += 1
            pending_order.last_attempt_at = now
            pending_order.failure_reason = ""
            pending_order.save(
                update_fields=[
                    "attempt_count",
                    "last_attempt_at",
                    "failure_reason",
                    "updated_at",
                ]
            )
            order_to_process = pending_order
            needs_reconciliation = True
        else:
            seq = len(existing_orders) + 1
            receipt = f"nst_bk_{booking.id}_{seq}"
            idempotency_key = f"rzp_order_bk_{booking.id}_seq_{seq}"
            order_to_process = PaymentOrder.objects.create(
                booking=booking,
                receipt=receipt,
                amount_paise=amount_paise,
                status=PaymentOrderStatus.PENDING,
                idempotency_key=idempotency_key,
                attempt_count=1,
                last_attempt_at=now,
            )

        booking_notes = {
            "booking_id": str(booking.id),
            "guest_id": str(booking.guest_id),
            "property_id": str(booking.property_id),
            "local_order_id": str(order_to_process.id),
        }

    # --------------------------------------------------
    # Phase 2: External Razorpay network call (NO DB TX)
    # --------------------------------------------------
    remote_order: dict[str, Any] | None = None

    try:
        if needs_reconciliation:
            remote_order = _reconcile_remote_order_by_receipt(order_to_process)

        if remote_order is None:
            remote_order = create_razorpay_order(
                amount_paise=int(order_to_process.amount_paise),
                receipt=order_to_process.receipt,
                notes=booking_notes,
            )
    except (PaymentGatewayTimeoutError, PaymentGatewayUnavailableError) as exc:
        # Uncertain outcome: immediately attempt receipt reconciliation once before returning.
        try:
            remote_order = _reconcile_remote_order_by_receipt(order_to_process)
        except PaymentServiceError:
            remote_order = None

        if remote_order is None:
            with transaction.atomic():
                locked_order = PaymentOrder.objects.select_for_update().get(
                    pk=order_to_process.pk
                )
                if not locked_order.razorpay_order_id:
                    locked_order.failure_reason = (
                        "Uncertain gateway timeout; pending receipt reconciliation."
                    )
                    locked_order.save(update_fields=["failure_reason", "updated_at"])
            raise exc
    except PaymentProviderValidationError as exc:
        with transaction.atomic():
            locked_order = PaymentOrder.objects.select_for_update().get(
                pk=order_to_process.pk
            )
            if not locked_order.razorpay_order_id:
                locked_order.status = PaymentOrderStatus.FAILED
                locked_order.failure_reason = exc.message[:500]
                locked_order.save(
                    update_fields=["status", "failure_reason", "updated_at"]
                )
        raise

    razorpay_order_id = str(remote_order.get("id") or "").strip()
    remote_amount = int(remote_order.get("amount") or 0)
    remote_currency = str(remote_order.get("currency") or "").upper()
    remote_status = str(remote_order.get("status") or "").lower()

    if (
        not razorpay_order_id
        or remote_amount != int(order_to_process.amount_paise)
        or remote_currency != "INR"
    ):
        with transaction.atomic():
            locked_order = PaymentOrder.objects.select_for_update().get(
                pk=order_to_process.pk
            )
            locked_order.status = PaymentOrderStatus.FAILED
            locked_order.failure_reason = "Provider returned mismatched order details."
            locked_order.save(
                update_fields=["status", "failure_reason", "updated_at"]
            )
        raise PaymentGatewayUnavailableError(
            "Payment gateway returned unexpected order details."
        )

    # --------------------------------------------------
    # Phase 3: Short DB transaction to persist order ID
    # --------------------------------------------------
    post_now = timezone.now()
    with transaction.atomic():
        booking = (
            Booking.objects.select_for_update()
            .select_related("guest")
            .get(pk=booking_id)
        )
        locked_order = PaymentOrder.objects.select_for_update().get(
            pk=order_to_process.pk
        )

        locked_order.razorpay_order_id = razorpay_order_id
        if remote_status == "paid":
            locked_order.status = PaymentOrderStatus.PAID
        elif remote_status == "attempted":
            locked_order.status = PaymentOrderStatus.ATTEMPTED
        else:
            locked_order.status = PaymentOrderStatus.CREATED
        locked_order.failure_reason = ""
        locked_order.save(
            update_fields=[
                "razorpay_order_id",
                "status",
                "failure_reason",
                "updated_at",
            ]
        )

        if booking.status != BookingStatus.HOLD or booking.hold_expires_at <= post_now:
            if booking.status == BookingStatus.HOLD and booking.hold_expires_at <= post_now:
                _expire_overdue_booking_in_tx(booking, post_now)
            raise PaymentStateConflictError(
                "Your booking hold expired while initializing payment.",
                code="BOOKING_HOLD_EXPIRED",
            )

        return {
            "booking_id": booking.id,
            "razorpay_order_id": locked_order.razorpay_order_id,
            "razorpay_key_id": key_id,
            "amount": int(locked_order.amount_paise),
            "currency": "INR",
            "hold_expires_at": booking.hold_expires_at,
        }


def reconcile_pending_payment_order(order_id: int) -> PaymentOrder | None:
    """
    Reconcile a PENDING or CREATED/ATTEMPTED PaymentOrder against Razorpay.
    Safe to call from Celery workers concurrently.
    """
    now = timezone.now()
    with transaction.atomic():
        order = (
            PaymentOrder.objects.select_for_update(skip_locked=True)
            .select_related("booking")
            .filter(id=order_id)
            .first()
        )
        if order is None:
            return None

        # Skip actively in-flight order creation
        if (
            order.status == PaymentOrderStatus.PENDING
            and not order.razorpay_order_id
            and order.last_attempt_at is not None
            and (now - order.last_attempt_at) < ORDER_IN_FLIGHT_WINDOW
            and not order.failure_reason
        ):
            return order

        local_id = order.id
        rzp_order_id = order.razorpay_order_id
        order_status = order.status

    try:
        if rzp_order_id:
            remote_order = fetch_razorpay_order(rzp_order_id)
        elif order_status == PaymentOrderStatus.PENDING:
            # Snapshot read
            order_snapshot = PaymentOrder.objects.get(pk=local_id)
            remote_order = _reconcile_remote_order_by_receipt(order_snapshot)
        else:
            return order
    except PaymentServiceError as exc:
        logger.warning("Order reconciliation deferred for order_id=%s: %s", local_id, exc)
        return None

    with transaction.atomic():
        locked_order = (
            PaymentOrder.objects.select_for_update()
            .select_related("booking")
            .get(pk=local_id)
        )
        if remote_order is None:
            # No order exists upstream for this timed-out receipt.
            if (
                locked_order.status == PaymentOrderStatus.PENDING
                and not locked_order.razorpay_order_id
            ):
                if (
                    locked_order.booking.status != BookingStatus.HOLD
                    or locked_order.booking.hold_expires_at <= timezone.now()
                    or locked_order.attempt_count >= MAX_ORDER_ATTEMPTS
                ):
                    locked_order.status = PaymentOrderStatus.FAILED
                    locked_order.failure_reason = (
                        "Reconciled: order was never created upstream before hold expiry."
                    )
                    locked_order.save(
                        update_fields=["status", "failure_reason", "updated_at"]
                    )
            return locked_order

        locked_order.razorpay_order_id = locked_order.razorpay_order_id or str(
            remote_order["id"]
        )
        remote_status = str(remote_order.get("status") or "").lower()
        if remote_status == "paid":
            locked_order.status = PaymentOrderStatus.PAID
        elif remote_status == "attempted" and locked_order.status != PaymentOrderStatus.PAID:
            locked_order.status = PaymentOrderStatus.ATTEMPTED
        elif locked_order.status == PaymentOrderStatus.PENDING:
            locked_order.status = PaymentOrderStatus.CREATED
        locked_order.failure_reason = ""
        locked_order.save(
            update_fields=[
                "razorpay_order_id",
                "status",
                "failure_reason",
                "updated_at",
            ]
        )
        return locked_order
