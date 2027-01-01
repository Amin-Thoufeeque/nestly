import json
import logging
from datetime import timedelta
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.payments.models import (
    OwnerLinkedAccount,
    OwnerTransfer,
    Payment,
    PaymentOrder,
    RazorpayWebhookEvent,
    Refund,
    RefundReason,
    RefundStatus,
    SettlementStatus,
)
from .exceptions import PaymentServiceError
from .linked_account_service import map_provider_activation_status
from .payment_service import finalize_payment_from_provider
from .razorpay_client import verify_razorpay_webhook_signature
from .refund_service import apply_provider_refund_state
from .transfer_service import apply_provider_transfer_state

logger = logging.getLogger(__name__)

MAX_WEBHOOK_ATTEMPTS = 10


def _dispatch_webhook_processing(webhook_event_pk: int) -> None:
    try:
        from apps.payments.tasks import process_webhook_event_task

        process_webhook_event_task.delay(webhook_event_pk)
    except Exception:
        logger.exception(
            "Unable to enqueue webhook task for event_pk=%s; Beat will recover.",
            webhook_event_pk,
        )


def ingest_razorpay_webhook(
    *,
    raw_body: bytes,
    signature: str,
    event_id: str,
) -> tuple[RazorpayWebhookEvent, bool]:
    """
    Authenticate and persist an incoming Razorpay webhook delivery:
    1. Verify `X-Razorpay-Signature` against the raw HTTP request body.
    2. Require `X-Razorpay-Event-Id` for idempotent deduplication.
    3. Persist `RazorpayWebhookEvent` before acknowledging delivery.
    4. Enqueue async processing after DB commit.
    """
    verify_razorpay_webhook_signature(raw_body=raw_body, signature=signature)

    cleaned_event_id = (event_id or "").strip()
    if not cleaned_event_id:
        raise PaymentServiceError(
            "Missing X-Razorpay-Event-Id header.",
            code="MISSING_WEBHOOK_EVENT_ID",
        )

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise PaymentServiceError(
            "Invalid JSON webhook payload.",
            code="INVALID_WEBHOOK_PAYLOAD",
        ) from exc

    if not isinstance(payload, dict):
        raise PaymentServiceError(
            "Webhook payload must be a JSON object.",
            code="INVALID_WEBHOOK_PAYLOAD",
        )

    event_type = str(payload.get("event") or "").strip()
    if not event_type:
        raise PaymentServiceError(
            "Webhook payload is missing 'event' type.",
            code="INVALID_WEBHOOK_PAYLOAD",
        )

    created = False
    try:
        with transaction.atomic():
            event_obj, created = RazorpayWebhookEvent.objects.get_or_create(
                event_id=cleaned_event_id[:100],
                defaults={
                    "event_type": event_type[:100],
                    "payload": payload,
                    "signature_valid": True,
                    "processed": False,
                },
            )
            if not event_obj.processed:
                transaction.on_commit(
                    lambda pk=event_obj.id: _dispatch_webhook_processing(pk)
                )
    except IntegrityError:
        event_obj = RazorpayWebhookEvent.objects.get(event_id=cleaned_event_id[:100])
        if not event_obj.processed:
            _dispatch_webhook_processing(event_obj.id)

    return event_obj, created


# --------------------------------------------------
# Event Handlers
# --------------------------------------------------


def _handle_payment_event(payload: dict[str, Any]) -> None:
    payment_entity = (
        payload.get("payload", {}).get("payment", {}).get("entity") or {}
    )
    if not payment_entity:
        return

    rzp_order_id = str(payment_entity.get("order_id") or "").strip()
    if not rzp_order_id:
        return

    order = PaymentOrder.objects.filter(razorpay_order_id=rzp_order_id).first()
    if order is None:
        notes = payment_entity.get("notes") or {}
        local_order_id = notes.get("local_order_id")
        if local_order_id and str(local_order_id).isdigit():
            order = PaymentOrder.objects.filter(id=int(local_order_id)).first()
            if order is not None and not order.razorpay_order_id:
                order.razorpay_order_id = rzp_order_id
                order.save(update_fields=["razorpay_order_id", "updated_at"])

    if order is None:
        logger.warning(
            "Webhook received payment for unknown razorpay_order_id=%s.",
            rzp_order_id,
        )
        return

    finalize_payment_from_provider(
        order=order,
        provider_payment=payment_entity,
        verified_source=True,
    )


def _handle_order_paid_event(payload: dict[str, Any]) -> None:
    order_entity = payload.get("payload", {}).get("order", {}).get("entity") or {}
    payment_entity = (
        payload.get("payload", {}).get("payment", {}).get("entity") or {}
    )
    if not payment_entity:
        return

    rzp_order_id = str(
        order_entity.get("id") or payment_entity.get("order_id") or ""
    ).strip()
    receipt = str(order_entity.get("receipt") or "").strip()

    order = None
    if rzp_order_id:
        order = PaymentOrder.objects.filter(razorpay_order_id=rzp_order_id).first()
    if order is None and receipt:
        order = PaymentOrder.objects.filter(receipt=receipt).first()
        if order is not None and rzp_order_id and not order.razorpay_order_id:
            order.razorpay_order_id = rzp_order_id
            order.save(update_fields=["razorpay_order_id", "updated_at"])

    if order is None:
        logger.warning("Webhook order.paid could not locate local PaymentOrder.")
        return

    finalize_payment_from_provider(
        order=order,
        provider_payment=payment_entity,
        verified_source=True,
    )


def _handle_refund_event(payload: dict[str, Any]) -> None:
    refund_entity = (
        payload.get("payload", {}).get("refund", {}).get("entity") or {}
    )
    if not refund_entity:
        return

    rzp_refund_id = str(refund_entity.get("id") or "").strip()
    rzp_payment_id = str(refund_entity.get("payment_id") or "").strip()
    notes = refund_entity.get("notes") or {}

    refund = None
    if rzp_refund_id:
        refund = Refund.objects.filter(razorpay_refund_id=rzp_refund_id).first()

    if refund is None and notes.get("idempotency_key"):
        refund = Refund.objects.filter(
            idempotency_key=str(notes["idempotency_key"])
        ).first()

    if refund is None and rzp_payment_id:
        refund = Refund.objects.filter(
            payment__razorpay_payment_id=rzp_payment_id
        ).first()

    if refund is None and rzp_payment_id:
        # Provider/dashboard-initiated refund for a known payment: record locally first.
        payment = Payment.objects.filter(razorpay_payment_id=rzp_payment_id).first()
        if payment is None:
            return
        with transaction.atomic():
            refund, _ = Refund.objects.get_or_create(
                payment=payment,
                defaults={
                    "razorpay_refund_id": rzp_refund_id or None,
                    "amount_paise": int(
                        refund_entity.get("amount") or payment.amount_paise
                    ),
                    "reason": RefundReason.BOOKING_UNFULFILLABLE,
                    "status": RefundStatus.PROCESSING,
                    "idempotency_key": f"rzp_refund_pay_{payment.id}",
                },
            )

    if refund is not None:
        apply_provider_refund_state(
            refund_id=refund.id,
            provider_refund=refund_entity,
        )


def _handle_transfer_event(event_type: str, payload: dict[str, Any]) -> None:
    transfer_entity = (
        payload.get("payload", {}).get("transfer", {}).get("entity") or {}
    )
    if not transfer_entity:
        return

    rzp_transfer_id = str(transfer_entity.get("id") or "").strip()
    notes = transfer_entity.get("notes") or {}

    transfer = None
    if rzp_transfer_id:
        transfer = OwnerTransfer.objects.filter(
            razorpay_transfer_id=rzp_transfer_id
        ).first()
    if transfer is None and notes.get("idempotency_key"):
        transfer = OwnerTransfer.objects.filter(
            idempotency_key=str(notes["idempotency_key"])
        ).first()
    if transfer is None and str(notes.get("transfer_id", "")).isdigit():
        transfer = OwnerTransfer.objects.filter(
            id=int(notes["transfer_id"])
        ).first()

    if transfer is None:
        return

    enriched = dict(transfer_entity)
    if event_type == "transfer.failed":
        enriched["status"] = "failed"
    elif event_type == "transfer.settled":
        enriched["status"] = enriched.get("status") or "processed"
        enriched["settlement_status"] = "settled"
    elif event_type == "transfer.processed":
        enriched["status"] = "processed"

    apply_provider_transfer_state(
        transfer_id=transfer.id,
        provider_transfer=enriched,
    )


def _handle_settlement_event(payload: dict[str, Any]) -> None:
    settlement_entity = (
        payload.get("payload", {}).get("settlement", {}).get("entity") or {}
    )
    settlement_id = str(settlement_entity.get("id") or "").strip()
    if not settlement_id:
        return

    now = timezone.now()
    with transaction.atomic():
        transfers = list(
            OwnerTransfer.objects.select_for_update().filter(
                razorpay_settlement_id=settlement_id
            )
        )
        for trf in transfers:
            if trf.settlement_status != SettlementStatus.SETTLED:
                trf.settlement_status = SettlementStatus.SETTLED
                trf.settled_at = trf.settled_at or now
                trf.save(
                    update_fields=["settlement_status", "settled_at", "updated_at"]
                )


def _handle_linked_account_event(event_type: str, payload: dict[str, Any]) -> None:
    account_entity = (
        payload.get("payload", {}).get("account", {}).get("entity")
        or payload.get("account_id")
        or {}
    )
    rzp_account_id = ""
    raw_status = ""
    if isinstance(account_entity, dict):
        rzp_account_id = str(account_entity.get("id") or "").strip()
        raw_status = str(account_entity.get("status") or "")
    elif isinstance(account_entity, str):
        rzp_account_id = account_entity.strip()

    if not rzp_account_id:
        rzp_account_id = str(payload.get("account_id") or "").strip()

    if not rzp_account_id:
        return

    if not raw_status and "." in event_type:
        raw_status = event_type.split(".", 1)[1]

    linked = OwnerLinkedAccount.objects.filter(
        razorpay_account_id=rzp_account_id
    ).first()
    if linked is None:
        return

    mapped_status, transfers_enabled = map_provider_activation_status(
        raw_status,
        has_account_id=True,
    )
    now = timezone.now()
    with transaction.atomic():
        locked = OwnerLinkedAccount.objects.select_for_update().get(pk=linked.pk)
        locked.status = mapped_status
        locked.provider_status = (raw_status or event_type)[:100]
        locked.transfers_enabled = transfers_enabled
        locked.last_synced_at = now
        if transfers_enabled:
            locked.onboarded_at = locked.onboarded_at or now
            locked.failure_reason = ""
        locked.save(
            update_fields=[
                "status",
                "provider_status",
                "transfers_enabled",
                "onboarded_at",
                "failure_reason",
                "last_synced_at",
                "updated_at",
            ]
        )


def _compute_webhook_backoff(attempts: int) -> timedelta:
    seconds = min(3600, 30 * (2 ** min(max(attempts - 1, 0), 7)))
    return timedelta(seconds=seconds)


def process_stored_webhook_event(webhook_event_pk: int) -> bool:
    """
    Process a persisted RazorpayWebhookEvent idempotently and transactionally.
    Retains failed events with bounded exponential backoff for Celery recovery.
    """
    now = timezone.now()
    with transaction.atomic():
        event = (
            RazorpayWebhookEvent.objects.select_for_update(skip_locked=True)
            .filter(id=webhook_event_pk)
            .first()
        )
        if event is None:
            return False

        if event.processed:
            return True

        if (
            event.next_retry_at is not None
            and event.next_retry_at > now
            and event.processing_attempts > 0
        ):
            return False

        if event.processing_attempts >= MAX_WEBHOOK_ATTEMPTS:
            return False

        event.processing_attempts += 1
        event.last_attempt_at = now
        event.save(update_fields=["processing_attempts", "last_attempt_at"])
        event_type = event.event_type
        payload = event.payload
        attempt_no = event.processing_attempts

    try:
        if event_type in ("payment.authorized", "payment.captured", "payment.failed"):
            _handle_payment_event(payload)
        elif event_type == "order.paid":
            _handle_order_paid_event(payload)
        elif event_type in ("refund.created", "refund.processed", "refund.failed"):
            _handle_refund_event(payload)
        elif event_type in ("transfer.processed", "transfer.failed", "transfer.settled"):
            _handle_transfer_event(event_type, payload)
        elif event_type in ("settlement.processed",):
            _handle_settlement_event(payload)
        elif event_type.startswith("account."):
            _handle_linked_account_event(event_type, payload)
        else:
            logger.info("Ignoring unhandled Razorpay webhook event_type=%s.", event_type)
    except Exception as exc:
        logger.exception(
            "Error processing RazorpayWebhookEvent id=%s (type=%s).",
            webhook_event_pk,
            event_type,
        )
        retry_at = timezone.now() + _compute_webhook_backoff(attempt_no)
        with transaction.atomic():
            locked = RazorpayWebhookEvent.objects.select_for_update().get(
                pk=webhook_event_pk
            )
            if not locked.processed:
                locked.last_error = str(exc)[:1000]
                locked.next_retry_at = (
                    None if attempt_no >= MAX_WEBHOOK_ATTEMPTS else retry_at
                )
                locked.save(update_fields=["last_error", "next_retry_at"])
        return False

    done_now = timezone.now()
    with transaction.atomic():
        locked = RazorpayWebhookEvent.objects.select_for_update().get(
            pk=webhook_event_pk
        )
        locked.processed = True
        locked.processed_at = locked.processed_at or done_now
        locked.last_error = ""
        locked.next_retry_at = None
        locked.save(
            update_fields=[
                "processed",
                "processed_at",
                "last_error",
                "next_retry_at",
            ]
        )
    return True
