import logging
from datetime import timedelta
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.payments.models import (
    CommissionRecord,
    CommissionStatus,
    OwnerLinkedAccount,
    OwnerTransfer,
    PaymentStatus,
    Refund,
    SettlementStatus,
    TransferStatus,
)
from .commission_service import mark_commission_earned
from .exceptions import (
    PaymentGatewayTimeoutError,
    PaymentGatewayUnavailableError,
    PaymentProviderValidationError,
    PaymentServiceError,
    RouteFeatureUnavailableError,
)
from .razorpay_client import (
    create_transfer_from_payment,
    fetch_payment_transfers,
    fetch_razorpay_transfer,
)
from .refund_service import get_check_out_datetime_ist
from .reversal_service import schedule_transfer_reversal_if_needed

logger = logging.getLogger(__name__)

TRANSFER_IN_FLIGHT_WINDOW = timedelta(seconds=30)
MAX_TRANSFER_ATTEMPTS = 8


def _compute_transfer_backoff(attempt_count: int) -> timedelta:
    seconds = min(7200, 60 * (2 ** min(max(attempt_count - 1, 0), 7)))
    return timedelta(seconds=seconds)


def ensure_owner_transfer_scheduled(
    *,
    commission_record: CommissionRecord,
    eligible_at=None,
) -> OwnerTransfer | None:
    """
    Create a PENDING OwnerTransfer for an EARNED CommissionRecord if:
    - No OwnerTransfer exists yet for this CommissionRecord.
    - No Refund obligation exists on the fulfilling Payment.
    - The booking owner has a verified, transfer-enabled OwnerLinkedAccount.
    Safe to call inside or outside an active transaction.
    """
    now = timezone.now()
    with transaction.atomic():
        locked_commission = (
            CommissionRecord.objects.select_for_update()
            .select_related("booking", "payment")
            .get(pk=commission_record.pk)
        )
        if locked_commission.status != CommissionStatus.EARNED:
            return None

        if Refund.objects.filter(payment=locked_commission.payment).exists():
            return None

        existing = (
            OwnerTransfer.objects.select_for_update()
            .filter(commission_record=locked_commission)
            .first()
        )
        if existing is not None:
            return existing

        linked_account = OwnerLinkedAccount.objects.filter(
            owner_id=locked_commission.booking.owner_id
        ).first()
        if linked_account is None or not linked_account.can_receive_transfers:
            return None

        transfer = OwnerTransfer.objects.create(
            commission_record=locked_commission,
            linked_account=linked_account,
            razorpay_account_id=linked_account.razorpay_account_id,
            amount_paise=locked_commission.owner_share_paise,
            status=TransferStatus.PENDING,
            settlement_status=SettlementStatus.PENDING,
            idempotency_key=f"rzp_trf_comm_{locked_commission.id}",
            eligible_at=eligible_at or now,
        )
        logger.info(
            "Scheduled OwnerTransfer id=%s (amount_paise=%s) for commission_id=%s.",
            transfer.id,
            transfer.amount_paise,
            locked_commission.id,
        )
        return transfer


def complete_finished_bookings(batch_size: int = 100) -> int:
    """
    Transition CONFIRMED bookings whose check-out time (11:00 AM IST on check_out_date)
    has elapsed to COMPLETED, mark their CommissionRecord EARNED, and schedule
    OwnerTransfer eligibility.
    """
    now = timezone.now()
    today_ist = now.astimezone(get_check_out_datetime_ist(now.date()).tzinfo).date()
    completed_count = 0

    candidate_ids = list(
        Booking.objects.filter(
            status=BookingStatus.CONFIRMED,
            check_out_date__lte=today_ist,
        )
        .order_by("check_out_date")
        .values_list("id", flat=True)[:batch_size]
    )

    for booking_id in candidate_ids:
        with transaction.atomic():
            booking = (
                Booking.objects.select_for_update(skip_locked=True)
                .filter(id=booking_id, status=BookingStatus.CONFIRMED)
                .first()
            )
            if booking is None:
                continue

            check_out_dt = get_check_out_datetime_ist(booking.check_out_date)
            if now < check_out_dt:
                continue

            booking.status = BookingStatus.COMPLETED
            booking.completed_at = now
            booking.save(update_fields=["status", "completed_at", "updated_at"])

            commission = (
                CommissionRecord.objects.select_for_update()
                .select_related("payment")
                .filter(booking=booking)
                .first()
            )
            if (
                commission is not None
                and commission.status == CommissionStatus.PENDING
                and not Refund.objects.filter(payment=commission.payment).exists()
            ):
                earned = mark_commission_earned(commission, earned_at=now)
                ensure_owner_transfer_scheduled(
                    commission_record=earned,
                    eligible_at=now,
                )

            completed_count += 1

    return completed_count


def prepare_missing_transfers_for_earned_commissions(batch_size: int = 100) -> int:
    """
    Backfill OwnerTransfer rows for EARNED commissions whose owners completed
    Razorpay Route onboarding after the booking had already completed.
    """
    created_count = 0
    earned_commissions = list(
        CommissionRecord.objects.select_related("booking", "payment")
        .filter(
            status=CommissionStatus.EARNED,
            owner_transfer__isnull=True,
            payment__refund__isnull=True,
            booking__owner__razorpay_linked_account__status="ACTIVE",
            booking__owner__razorpay_linked_account__transfers_enabled=True,
        )
        .order_by("earned_at")[:batch_size]
    )

    for commission in earned_commissions:
        eligible_at = get_check_out_datetime_ist(commission.booking.check_out_date)
        transfer = ensure_owner_transfer_scheduled(
            commission_record=commission,
            eligible_at=eligible_at,
        )
        if transfer is not None:
            created_count += 1

    return created_count


def _match_existing_provider_transfer(
    items: list[dict[str, Any]],
    transfer: OwnerTransfer,
) -> dict[str, Any] | None:
    for item in items:
        notes = item.get("notes") or {}
        if (
            notes.get("idempotency_key") == transfer.idempotency_key
            or str(notes.get("transfer_id")) == str(transfer.id)
        ):
            return item

    for item in items:
        if (
            item.get("recipient") == transfer.razorpay_account_id
            and int(item.get("amount", 0)) == int(transfer.amount_paise)
        ):
            return item

    return None


def apply_provider_transfer_state(
    *,
    transfer_id: int,
    provider_transfer: dict[str, Any],
) -> OwnerTransfer:
    """
    Transactionally synchronize OwnerTransfer status and bank settlement_status
    from a Razorpay Route transfer entity, and guard against transfer/refund races.
    """
    now = timezone.now()
    rzp_transfer_id = str(provider_transfer.get("id") or "").strip()
    remote_status = str(provider_transfer.get("status") or "").lower()
    remote_settlement_status = str(
        provider_transfer.get("settlement_status") or ""
    ).lower()
    remote_settlement_id = (
        str(provider_transfer.get("recipient_settlement_id") or "").strip() or None
    )
    is_on_hold = bool(provider_transfer.get("on_hold", False))

    with transaction.atomic():
        locked_transfer = (
            OwnerTransfer.objects.select_for_update()
            .select_related("commission_record__payment")
            .get(pk=transfer_id)
        )
        locked_commission = CommissionRecord.objects.select_for_update().get(
            pk=locked_transfer.commission_record_id
        )

        if rzp_transfer_id:
            locked_transfer.razorpay_transfer_id = rzp_transfer_id
        if remote_settlement_id:
            locked_transfer.razorpay_settlement_id = remote_settlement_id

        # Map settlement status separately from transfer processing status
        if remote_settlement_status == "settled":
            locked_transfer.settlement_status = SettlementStatus.SETTLED
            locked_transfer.settled_at = locked_transfer.settled_at or now
        elif is_on_hold or remote_settlement_status == "on_hold":
            if locked_transfer.settlement_status != SettlementStatus.SETTLED:
                locked_transfer.settlement_status = SettlementStatus.ON_HOLD
        elif remote_settlement_status == "failed":
            if locked_transfer.settlement_status != SettlementStatus.SETTLED:
                locked_transfer.settlement_status = SettlementStatus.FAILED

        # Map transfer status without downgrading REVERSED
        if locked_transfer.status != TransferStatus.REVERSED:
            if remote_status in ("processed", "settled") or (
                rzp_transfer_id and remote_status not in ("failed", "pending", "created")
            ):
                locked_transfer.status = TransferStatus.PROCESSED
                locked_transfer.transferred_at = locked_transfer.transferred_at or now
                locked_transfer.next_retry_at = None
                locked_transfer.failure_reason = ""
            elif remote_status == "failed":
                locked_transfer.status = TransferStatus.FAILED
                locked_transfer.next_retry_at = None
                locked_transfer.failure_reason = str(
                    provider_transfer.get("error", {}).get("description")
                    if isinstance(provider_transfer.get("error"), dict)
                    else "Provider reported transfer failure."
                )[:500]
            else:
                # "pending" or "created"
                locked_transfer.status = TransferStatus.PROCESSING
                locked_transfer.next_retry_at = now + timedelta(minutes=5)

        locked_transfer.save()

        # Race protection: if commission became VOIDED or payment has a Refund while
        # the transfer was in flight and succeeded upstream, immediately schedule reversal!
        if locked_transfer.status == TransferStatus.PROCESSED:
            refund = Refund.objects.filter(
                payment_id=locked_commission.payment_id
            ).first()
            if (
                locked_commission.status == CommissionStatus.VOIDED
                or refund is not None
            ) and refund is not None:
                schedule_transfer_reversal_if_needed(
                    transfer=locked_transfer,
                    refund=refund,
                )

        return locked_transfer


def process_owner_transfer(
    transfer_id: int,
    *,
    force_reconcile: bool = False,
) -> OwnerTransfer | None:
    """
    Execute or reconcile an eligible OwnerTransfer via Razorpay Route.
    - Never fakes transfers if Route is disabled.
    - Never holds DB locks across external API calls.
    - Reconciles existing payment transfers before submitting after any prior attempt.
    """
    now = timezone.now()
    with transaction.atomic():
        transfer = (
            OwnerTransfer.objects.select_for_update(skip_locked=True)
            .select_related(
                "commission_record__payment",
                "commission_record__booking",
                "linked_account",
            )
            .filter(id=transfer_id)
            .first()
        )
        if transfer is None:
            return None

        if transfer.status in (
            TransferStatus.CANCELLED,
            TransferStatus.REVERSED,
        ):
            return transfer

        if transfer.status == TransferStatus.PROCESSED and not force_reconcile:
            return transfer

        if transfer.status == TransferStatus.FAILED and not force_reconcile:
            return transfer

        if not force_reconcile and transfer.eligible_at > now:
            return transfer

        if (
            not force_reconcile
            and transfer.next_retry_at is not None
            and transfer.next_retry_at > now
        ):
            return transfer

        if (
            not force_reconcile
            and transfer.status == TransferStatus.PROCESSING
            and transfer.last_attempt_at is not None
            and (now - transfer.last_attempt_at) < TRANSFER_IN_FLIGHT_WINDOW
        ):
            return transfer

        commission = CommissionRecord.objects.select_for_update().get(
            pk=transfer.commission_record_id
        )
        has_refund = Refund.objects.filter(payment_id=commission.payment_id).exists()

        # Prevent transfers for voided commissions or payments with refund obligations
        if (
            commission.status == CommissionStatus.VOIDED
            or has_refund
            or commission.payment.status == PaymentStatus.REFUNDED
        ):
            if not transfer.razorpay_transfer_id:
                transfer.status = TransferStatus.CANCELLED
                transfer.cancelled_at = now
                transfer.next_retry_at = None
                transfer.failure_reason = (
                    "Cancelled due to refund obligation or voided commission."
                )
                transfer.save(
                    update_fields=[
                        "status",
                        "cancelled_at",
                        "next_retry_at",
                        "failure_reason",
                        "updated_at",
                    ]
                )
                return transfer

        if commission.status != CommissionStatus.EARNED and not transfer.razorpay_transfer_id:
            return transfer

        if not transfer.linked_account.can_receive_transfers and not transfer.razorpay_transfer_id:
            transfer.next_retry_at = now + timedelta(minutes=30)
            transfer.failure_reason = "Owner Linked Account is not active for transfers."
            transfer.save(
                update_fields=["next_retry_at", "failure_reason", "updated_at"]
            )
            return transfer

        must_reconcile_first = (
            transfer.attempt_count > 0
            or transfer.status == TransferStatus.PROCESSING
            or bool(transfer.razorpay_transfer_id)
        )
        rzp_transfer_id = transfer.razorpay_transfer_id
        rzp_payment_id = commission.payment.razorpay_payment_id
        rzp_account_id = transfer.razorpay_account_id
        amount_paise = int(transfer.amount_paise)
        idempotency_key = transfer.idempotency_key
        booking_id = commission.booking_id
        commission_id = commission.id

        if transfer.status != TransferStatus.PROCESSED:
            transfer.status = TransferStatus.PROCESSING
        transfer.attempt_count += 1
        transfer.last_attempt_at = now
        transfer.save(
            update_fields=[
                "status",
                "attempt_count",
                "last_attempt_at",
                "updated_at",
            ]
        )
        attempt_no = transfer.attempt_count

    provider_transfer: dict[str, Any] | None = None

    try:
        if rzp_transfer_id:
            provider_transfer = fetch_razorpay_transfer(rzp_transfer_id)
        elif must_reconcile_first:
            snapshot = OwnerTransfer.objects.get(pk=transfer_id)
            existing_transfers = fetch_payment_transfers(rzp_payment_id)
            provider_transfer = _match_existing_provider_transfer(
                existing_transfers,
                snapshot,
            )

        if provider_transfer is None:
            created_items = create_transfer_from_payment(
                razorpay_payment_id=rzp_payment_id,
                razorpay_account_id=rzp_account_id,
                amount_paise=amount_paise,
                notes={
                    "transfer_id": str(transfer_id),
                    "commission_id": str(commission_id),
                    "booking_id": str(booking_id),
                    "idempotency_key": idempotency_key,
                },
                on_hold=False,
            )
            if not created_items:
                raise PaymentGatewayUnavailableError(
                    "Razorpay Route returned an empty transfer list."
                )
            provider_transfer = created_items[0]
    except (
        PaymentGatewayTimeoutError,
        PaymentGatewayUnavailableError,
        RouteFeatureUnavailableError,
    ) as exc:
        retry_at = timezone.now() + _compute_transfer_backoff(attempt_no)
        with transaction.atomic():
            locked = OwnerTransfer.objects.select_for_update().get(pk=transfer_id)
            if locked.status not in (TransferStatus.PROCESSED, TransferStatus.REVERSED):
                locked.status = TransferStatus.PROCESSING
                locked.next_retry_at = retry_at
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
    except PaymentProviderValidationError as exc:
        with transaction.atomic():
            locked = OwnerTransfer.objects.select_for_update().get(pk=transfer_id)
            if locked.status not in (TransferStatus.PROCESSED, TransferStatus.REVERSED):
                if attempt_no >= MAX_TRANSFER_ATTEMPTS or not locked.razorpay_transfer_id:
                    locked.status = TransferStatus.FAILED
                    locked.next_retry_at = None
                else:
                    locked.next_retry_at = timezone.now() + _compute_transfer_backoff(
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
    except PaymentServiceError as exc:
        logger.warning("Owner transfer error for transfer_id=%s: %s", transfer_id, exc)
        return None

    return apply_provider_transfer_state(
        transfer_id=transfer_id,
        provider_transfer=provider_transfer,
    )
