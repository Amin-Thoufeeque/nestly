import logging
from datetime import timedelta

from celery import shared_task
from django.core.mail import send_mail
from django.conf import settings
from django.db.models import Q
from django.utils import timezone

from apps.bookings.models import Booking, BookingStatus
from apps.payments.models import (
    OwnerTransfer,
    Payment,
    PaymentOrder,
    PaymentOrderStatus,
    PaymentStatus,
    RazorpayWebhookEvent,
    Refund,
    RefundStatus,
    SettlementStatus,
    TransferReversal,
    TransferReversalStatus,
    TransferStatus,
)
from .services.order_service import reconcile_pending_payment_order
from .services.payment_service import (
    reconcile_order_payments,
    reconcile_single_payment,
)
from .services.refund_service import REFUND_IN_FLIGHT_WINDOW, process_refund
from .services.reversal_service import (
    REVERSAL_IN_FLIGHT_WINDOW,
    process_transfer_reversal,
)
from .services.transfer_service import (
    TRANSFER_IN_FLIGHT_WINDOW,
    complete_finished_bookings,
    prepare_missing_transfers_for_earned_commissions,
    process_owner_transfer,
)
from .services.webhook_service import (
    MAX_WEBHOOK_ATTEMPTS,
    process_stored_webhook_event,
)

logger = logging.getLogger(__name__)


@shared_task(
    name="apps.payments.tasks.process_webhook_event_task",
    bind=True,
    max_retries=5,
)
def process_webhook_event_task(self, webhook_event_pk: int) -> bool:
    """Process a single persisted RazorpayWebhookEvent asynchronously."""
    return process_stored_webhook_event(webhook_event_pk)


@shared_task(name="apps.payments.tasks.recover_unprocessed_webhooks_task")
def recover_unprocessed_webhooks_task(batch_size: int = 50) -> int:
    """
    Periodic recovery task (every 1 min) for stored webhook events that were
    missed by task dispatch or failed earlier with transient errors.
    """
    now = timezone.now()
    stale_cutoff = now - timedelta(seconds=5)

    candidate_ids = list(
        RazorpayWebhookEvent.objects.filter(
            processed=False,
            processing_attempts__lt=MAX_WEBHOOK_ATTEMPTS,
            received_at__lte=stale_cutoff,
        )
        .filter(Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=now))
        .order_by("received_at")
        .values_list("id", flat=True)[:batch_size]
    )

    processed_count = 0
    for event_pk in candidate_ids:
        if process_stored_webhook_event(event_pk):
            processed_count += 1
    return processed_count


@shared_task(name="apps.payments.tasks.reconcile_payments_and_orders_task")
def reconcile_payments_and_orders_task(batch_size: int = 50) -> dict[str, int]:
    """
    Periodic payment reconciliation task (every 2 mins):
    1. Reconciles PENDING PaymentOrders whose external create call timed out.
    2. Polls CREATED / ATTEMPTED PaymentOrders to catch lost callbacks/webhooks.
    3. Reconciles PENDING / AUTHORIZED Payments awaiting capture.
    """
    now = timezone.now()
    recent_cutoff = now - timedelta(seconds=20)
    lookback_cutoff = now - timedelta(hours=24)

    pending_order_ids = list(
        PaymentOrder.objects.filter(
            status=PaymentOrderStatus.PENDING,
            updated_at__lte=recent_cutoff,
            created_at__gte=lookback_cutoff,
        )
        .order_by("created_at")
        .values_list("id", flat=True)[:batch_size]
    )
    reconciled_orders = 0
    for order_id in pending_order_ids:
        if reconcile_pending_payment_order(order_id) is not None:
            reconciled_orders += 1

    active_orders = list(
        PaymentOrder.objects.filter(
            status__in=[PaymentOrderStatus.CREATED, PaymentOrderStatus.ATTEMPTED],
            razorpay_order_id__isnull=False,
            updated_at__lte=recent_cutoff,
            created_at__gte=lookback_cutoff,
        ).order_by("updated_at")[:batch_size]
    )
    synced_order_payments = 0
    for order in active_orders:
        synced_order_payments += reconcile_order_payments(order)

    pending_payment_ids = list(
        Payment.objects.filter(
            status__in=[PaymentStatus.PENDING, PaymentStatus.AUTHORIZED],
            updated_at__lte=recent_cutoff,
            created_at__gte=lookback_cutoff,
        )
        .order_by("updated_at")
        .values_list("id", flat=True)[:batch_size]
    )
    reconciled_payments = 0
    for payment_id in pending_payment_ids:
        if reconcile_single_payment(payment_id) is not None:
            reconciled_payments += 1

    return {
        "reconciled_orders": reconciled_orders,
        "synced_order_payments": synced_order_payments,
        "reconciled_payments": reconciled_payments,
    }


@shared_task(
    name="apps.payments.tasks.process_refund_task",
    bind=True,
    max_retries=5,
)
def process_refund_task(self, refund_id: int) -> bool:
    """Process a single scheduled Refund asynchronously."""
    result = process_refund(refund_id)
    return result is not None


@shared_task(name="apps.payments.tasks.process_and_reconcile_refunds_task")
def process_and_reconcile_refunds_task(batch_size: int = 50) -> int:
    """
    Periodic refund execution & interrupted-operation recovery task (every 5 mins).
    Safely processes PENDING refunds and reconciles stale PROCESSING refunds.
    """
    now = timezone.now()
    stale_processing_cutoff = now - REFUND_IN_FLIGHT_WINDOW

    candidate_ids = list(
        Refund.objects.filter(
            Q(status=RefundStatus.PENDING)
            | Q(
                status=RefundStatus.PROCESSING,
                last_attempt_at__lte=stale_processing_cutoff,
            )
            | Q(status=RefundStatus.PROCESSING, last_attempt_at__isnull=True)
        )
        .filter(Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=now))
        .order_by("created_at")
        .values_list("id", flat=True)[:batch_size]
    )

    handled = 0
    for refund_id in candidate_ids:
        if process_refund(refund_id) is not None:
            handled += 1
    return handled


@shared_task(name="apps.payments.tasks.complete_finished_bookings_task")
def complete_finished_bookings_task(batch_size: int = 100) -> int:
    """Periodic task (every 5 mins) transitioning finished stays to COMPLETED."""
    return complete_finished_bookings(batch_size=batch_size)


@shared_task(name="apps.payments.tasks.process_eligible_owner_transfers_task")
def process_eligible_owner_transfers_task(batch_size: int = 50) -> int:
    """
    Periodic task (every 15 mins) creating and executing eligible Razorpay Route
    transfers for completed bookings with EARNED commissions.
    """
    prepare_missing_transfers_for_earned_commissions(batch_size=batch_size)

    now = timezone.now()
    candidate_ids = list(
        OwnerTransfer.objects.filter(
            status=TransferStatus.PENDING,
            eligible_at__lte=now,
        )
        .filter(Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=now))
        .order_by("eligible_at")
        .values_list("id", flat=True)[:batch_size]
    )

    processed = 0
    for transfer_id in candidate_ids:
        if process_owner_transfer(transfer_id) is not None:
            processed += 1
    return processed


@shared_task(
    name="apps.payments.tasks.process_transfer_reversal_task",
    bind=True,
    max_retries=5,
)
def process_transfer_reversal_task(self, reversal_id: int) -> bool:
    """Process a single TransferReversal asynchronously."""
    result = process_transfer_reversal(reversal_id)
    return result is not None


@shared_task(name="apps.payments.tasks.reconcile_transfers_and_reversals_task")
def reconcile_transfers_and_reversals_task(batch_size: int = 50) -> dict[str, int]:
    """
    Periodic task (every 15 mins):
    1. Recovers interrupted PROCESSING transfers and syncs settlement status for
       PROCESSED transfers still awaiting bank settlement.
    2. Processes PENDING / stale PROCESSING TransferReversals.
    """
    now = timezone.now()
    stale_transfer_cutoff = now - TRANSFER_IN_FLIGHT_WINDOW
    stale_reversal_cutoff = now - REVERSAL_IN_FLIGHT_WINDOW

    transfer_ids = list(
        OwnerTransfer.objects.filter(
            Q(
                status=TransferStatus.PROCESSING,
                last_attempt_at__lte=stale_transfer_cutoff,
            )
            | Q(
                status=TransferStatus.PROCESSED,
                settlement_status__in=[
                    SettlementStatus.PENDING,
                    SettlementStatus.ON_HOLD,
                ],
                updated_at__lte=now - timedelta(minutes=10),
            )
        )
        .filter(Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=now))
        .order_by("updated_at")
        .values_list("id", flat=True)[:batch_size]
    )
    reconciled_transfers = 0
    for trf_id in transfer_ids:
        if process_owner_transfer(trf_id, force_reconcile=True) is not None:
            reconciled_transfers += 1

    reversal_ids = list(
        TransferReversal.objects.filter(
            Q(status=TransferReversalStatus.PENDING)
            | Q(
                status=TransferReversalStatus.PROCESSING,
                last_attempt_at__lte=stale_reversal_cutoff,
            )
        )
        .filter(Q(next_retry_at__isnull=True) | Q(next_retry_at__lte=now))
        .order_by("created_at")
        .values_list("id", flat=True)[:batch_size]
    )
    reconciled_reversals = 0
    for rev_id in reversal_ids:
        if process_transfer_reversal(rev_id) is not None:
            reconciled_reversals += 1

    return {
        "reconciled_transfers": reconciled_transfers,
        "reconciled_reversals": reconciled_reversals,
    }


@shared_task(name="apps.payments.tasks.send_booking_confirmation_notification_task")
def send_booking_confirmation_notification_task(booking_id: int) -> bool:
    """Send an asynchronous booking confirmation email after confirmed payment."""
    booking = (
        Booking.objects.select_related("guest", "owner", "property")
        .filter(id=booking_id, status=BookingStatus.CONFIRMED)
        .first()
    )
    if booking is None:
        return False

    amount_rupees = booking.total_amount_paise / 100
    subject = f"Nestly Booking Confirmed — {booking.property_title_snapshot}"
    body = (
        f"Hello {booking.guest.name},\n\n"
        f"Your stay at {booking.property_title_snapshot} is confirmed!\n"
        f"Booking ID: #{booking.id}\n"
        f"Check-in: {booking.check_in_date.isoformat()} (10:00 AM IST)\n"
        f"Check-out: {booking.check_out_date.isoformat()}\n"
        f"Guests: {booking.guest_count}\n"
        f"Total Paid: INR {amount_rupees:,.2f}\n\n"
        f"Thank you for booking with Nestly."
    )

    try:
        send_mail(
            subject=subject,
            message=body,
            from_email=getattr(
                settings, "DEFAULT_FROM_EMAIL", "Nestly <noreply@nestly.com>"
            ),
            recipient_list=[booking.guest.email],
            fail_silently=False,
        )
        return True
    except Exception:
        logger.exception(
            "Booking confirmation email delivery failed for booking_id=%s.",
            booking_id,
        )
        return False
