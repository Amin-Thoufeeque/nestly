import logging
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from apps.payments.models import (
    CommissionRecord,
    OwnerTransfer,
    Refund,
    TransferReversal,
    TransferReversalStatus,
    TransferStatus,
)
from .exceptions import (
    PaymentGatewayTimeoutError,
    PaymentGatewayUnavailableError,
    PaymentProviderValidationError,
    PaymentServiceError,
    RouteFeatureUnavailableError,
)
from .razorpay_client import (
    fetch_transfer_reversals,
    reverse_razorpay_transfer,
)

logger = logging.getLogger(__name__)

REVERSAL_IN_FLIGHT_WINDOW = timedelta(seconds=30)
MAX_REVERSAL_ATTEMPTS = 8


def _dispatch_reversal_task(reversal_id: int) -> None:
    try:
        from apps.payments.tasks import process_transfer_reversal_task

        process_transfer_reversal_task.delay(reversal_id)
    except Exception:
        logger.exception(
            "Unable to enqueue transfer reversal task for reversal_id=%s; Beat will recover.",
            reversal_id,
        )


def schedule_transfer_reversal_if_needed(
    *,
    transfer: OwnerTransfer,
    refund: Refund,
) -> TransferReversal:
    """
    Create or return the unique TransferReversal for a PROCESSED OwnerTransfer
    whose underlying booking/payment has a refund obligation.
    Must be called inside an active transaction.atomic().
    """
    locked_transfer = OwnerTransfer.objects.select_for_update().get(pk=transfer.pk)
    existing = (
        TransferReversal.objects.select_for_update()
        .filter(transfer=locked_transfer)
        .first()
    )
    if existing is not None:
        return existing

    reversal = TransferReversal.objects.create(
        transfer=locked_transfer,
        refund=refund,
        amount_paise=locked_transfer.amount_paise,
        status=TransferReversalStatus.PENDING,
        idempotency_key=f"rzp_rev_trf_{locked_transfer.id}",
    )
    transaction.on_commit(lambda r_id=reversal.id: _dispatch_reversal_task(r_id))
    logger.info(
        "Scheduled TransferReversal id=%s for transfer_id=%s (refund_id=%s).",
        reversal.id,
        locked_transfer.id,
        refund.id,
    )
    return reversal


def handle_transfer_on_commission_voided(
    *,
    commission_record: CommissionRecord,
    refund: Refund,
) -> TransferReversal | None:
    """
    Respond to a voided CommissionRecord inside an active DB transaction:
    - Cancel PENDING / unsubmitted FAILED OwnerTransfer records.
    - Schedule a TransferReversal if an OwnerTransfer was already PROCESSED.
    - Leave PROCESSING transfers to be caught and reversed upon reconciliation.
    """
    now = timezone.now()
    transfer = (
        OwnerTransfer.objects.select_for_update()
        .filter(commission_record=commission_record)
        .first()
    )
    if transfer is None:
        return None

    if (
        transfer.status in (TransferStatus.PENDING, TransferStatus.FAILED)
        and not transfer.razorpay_transfer_id
    ):
        transfer.status = TransferStatus.CANCELLED
        transfer.cancelled_at = now
        transfer.next_retry_at = None
        transfer.save(
            update_fields=["status", "cancelled_at", "next_retry_at", "updated_at"]
        )
        logger.info("Cancelled pending OwnerTransfer id=%s.", transfer.id)
        return None

    if transfer.status == TransferStatus.PROCESSED and transfer.razorpay_transfer_id:
        return schedule_transfer_reversal_if_needed(transfer=transfer, refund=refund)

    return None


def _compute_backoff(attempt_count: int) -> timedelta:
    seconds = min(3600, 30 * (2 ** min(max(attempt_count - 1, 0), 7)))
    return timedelta(seconds=seconds)


def process_transfer_reversal(
    reversal_id: int,
    *,
    force_reconcile: bool = False,
) -> TransferReversal | None:
    """
    Execute or reconcile a TransferReversal via Razorpay Route APIs.
    Reconciles existing provider reversals before submitting another request
    to avoid duplicate reversals after timeouts.
    """
    now = timezone.now()
    with transaction.atomic():
        reversal = (
            TransferReversal.objects.select_for_update(skip_locked=True)
            .select_related("transfer")
            .filter(id=reversal_id)
            .first()
        )
        if reversal is None:
            return None

        if reversal.status == TransferReversalStatus.PROCESSED:
            return reversal

        if reversal.status == TransferReversalStatus.FAILED and not force_reconcile:
            return reversal

        if (
            not force_reconcile
            and reversal.next_retry_at is not None
            and reversal.next_retry_at > now
        ):
            return reversal

        if (
            not force_reconcile
            and reversal.status == TransferReversalStatus.PROCESSING
            and reversal.last_attempt_at is not None
            and (now - reversal.last_attempt_at) < REVERSAL_IN_FLIGHT_WINDOW
        ):
            return reversal

        rzp_transfer_id = reversal.transfer.razorpay_transfer_id
        if not rzp_transfer_id:
            reversal.status = TransferReversalStatus.FAILED
            reversal.failure_reason = "Associated transfer has no Razorpay transfer ID."
            reversal.save(
                update_fields=["status", "failure_reason", "updated_at"]
            )
            return reversal

        should_check_existing = (
            reversal.attempt_count > 0
            or reversal.status == TransferReversalStatus.PROCESSING
            or bool(reversal.razorpay_reversal_id)
        )
        reversal.status = TransferReversalStatus.PROCESSING
        reversal.attempt_count += 1
        reversal.last_attempt_at = now
        reversal.save(
            update_fields=[
                "status",
                "attempt_count",
                "last_attempt_at",
                "updated_at",
            ]
        )
        amount_paise = int(reversal.amount_paise)
        attempt_no = reversal.attempt_count

    remote_reversal = None
    try:
        if should_check_existing:
            existing_items = fetch_transfer_reversals(rzp_transfer_id)
            for item in existing_items:
                if int(item.get("amount", 0)) == amount_paise:
                    remote_reversal = item
                    break

        if remote_reversal is None:
            remote_reversal = reverse_razorpay_transfer(
                razorpay_transfer_id=rzp_transfer_id,
                amount_paise=amount_paise,
            )
    except (
        PaymentGatewayTimeoutError,
        PaymentGatewayUnavailableError,
        RouteFeatureUnavailableError,
    ) as exc:
        retry_at = timezone.now() + _compute_backoff(attempt_no)
        with transaction.atomic():
            locked = TransferReversal.objects.select_for_update().get(pk=reversal_id)
            if locked.status != TransferReversalStatus.PROCESSED:
                locked.next_retry_at = retry_at
                locked.failure_reason = exc.message[:500]
                locked.save(
                    update_fields=["next_retry_at", "failure_reason", "updated_at"]
                )
        return None
    except PaymentProviderValidationError as exc:
        with transaction.atomic():
            locked = TransferReversal.objects.select_for_update().get(pk=reversal_id)
            if locked.status != TransferReversalStatus.PROCESSED:
                if attempt_no >= MAX_REVERSAL_ATTEMPTS:
                    locked.status = TransferReversalStatus.FAILED
                    locked.next_retry_at = None
                else:
                    locked.next_retry_at = timezone.now() + _compute_backoff(attempt_no)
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
    except PaymentServiceError as exc:
        logger.warning("Reversal error for reversal_id=%s: %s", reversal_id, exc)
        return None

    rzp_reversal_id = str(remote_reversal.get("id") or "").strip()
    if not rzp_reversal_id:
        return None

    done_now = timezone.now()
    with transaction.atomic():
        locked = (
            TransferReversal.objects.select_for_update()
            .select_related("transfer")
            .get(pk=reversal_id)
        )
        locked_transfer = OwnerTransfer.objects.select_for_update().get(
            pk=locked.transfer_id
        )

        locked.razorpay_reversal_id = rzp_reversal_id
        locked.status = TransferReversalStatus.PROCESSED
        locked.processed_at = locked.processed_at or done_now
        locked.next_retry_at = None
        locked.failure_reason = ""
        locked.save(
            update_fields=[
                "razorpay_reversal_id",
                "status",
                "processed_at",
                "next_retry_at",
                "failure_reason",
                "updated_at",
            ]
        )

        if locked_transfer.status != TransferStatus.REVERSED:
            locked_transfer.status = TransferStatus.REVERSED
            locked_transfer.reversed_at = done_now
            locked_transfer.save(
                update_fields=["status", "reversed_at", "updated_at"]
            )

        return locked
