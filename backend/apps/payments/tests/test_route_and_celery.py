from datetime import timedelta
from unittest.mock import patch

from django.db import transaction
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.bookings.models import Booking, BookingStatus
from apps.core.redis_client import get_redis_client, reset_redis_client
from apps.payments.models import (
    CommissionRecord,
    CommissionStatus,
    LinkedAccountStatus,
    OwnerLinkedAccount,
    OwnerTransfer,
    PaymentOrder,
    PaymentOrderStatus,
    RazorpayWebhookEvent,
    Refund,
    RefundReason,
    RefundStatus,
    SettlementStatus,
    TransferReversal,
    TransferReversalStatus,
    TransferStatus,
)
from apps.payments.services.commission_service import mark_commission_earned
from apps.payments.services.exceptions import (
    PaymentProviderValidationError,
    RouteFeatureUnavailableError,
)
from apps.payments.services.payment_service import finalize_payment_from_provider
from apps.payments.services.razorpay_client import reset_razorpay_client
from apps.payments.services.refund_service import schedule_full_refund
from apps.payments.services.reversal_service import process_transfer_reversal
from apps.payments.services.transfer_service import (
    apply_provider_transfer_state,
    ensure_owner_transfer_scheduled,
    process_owner_transfer,
)
from apps.payments.tasks import (
    complete_finished_bookings_task,
    process_and_reconcile_refunds_task,
    process_eligible_owner_transfers_task,
    reconcile_payments_and_orders_task,
    reconcile_transfers_and_reversals_task,
    recover_unprocessed_webhooks_task,
)
from .helpers import (
    TEST_FERNET_KEY,
    TEST_RAZORPAY_KEY_ID,
    TEST_RAZORPAY_KEY_SECRET,
    TEST_RAZORPAY_WEBHOOK_SECRET,
    TEST_REDIS_URL,
    create_booking_fixtures,
)


@override_settings(
    REDIS_URL=TEST_REDIS_URL,
    RAZORPAY_KEY_ID=TEST_RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET=TEST_RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET=TEST_RAZORPAY_WEBHOOK_SECRET,
    BANK_ENCRYPTION_KEY=TEST_FERNET_KEY,
)
class RouteTransfersAndCeleryTests(TransactionTestCase):
    def setUp(self):
        reset_redis_client()
        reset_razorpay_client()
        self.redis = get_redis_client()
        self.redis.flushdb()
        self.client = APIClient()

    def tearDown(self):
        try:
            self.redis.flushdb()
        finally:
            reset_redis_client()
            reset_razorpay_client()

    @patch("apps.payments.services.linked_account_service.update_route_product_settlements")
    @patch("apps.payments.services.linked_account_service.request_route_product_configuration")
    @patch("apps.payments.services.linked_account_service.create_route_stakeholder")
    @patch("apps.payments.services.linked_account_service.create_route_linked_account")
    def test_owner_linked_account_onboarding_and_eligibility(
        self,
        mock_create_acc,
        mock_create_stakeholder,
        mock_req_product,
        mock_update_settlements,
    ):
        fx = create_booking_fixtures("30")
        owner = fx["owner"]

        mock_create_acc.return_value = {"id": "acc_owner_30", "status": "created"}
        mock_create_stakeholder.return_value = {"id": "sth_owner_30"}
        mock_req_product.return_value = {"id": "acc_prd_30"}
        mock_update_settlements.return_value = {
            "id": "acc_prd_30",
            "activation_status": "activated",
        }

        # Guest cannot access owner onboarding endpoints
        self.client.force_authenticate(user=fx["guest"])
        forbidden = self.client.get("/api/owner/razorpay/status/")
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # Owner onboards Linked Account
        self.client.force_authenticate(user=owner)
        res = self.client.post(
            "/api/owner/razorpay/onboard/",
            {
                "business_type": "individual",
                "pan": "ABCDE1234F",
                "street1": "10 Forest Ridge",
                "city": "Madikeri",
                "state": "Karnataka",
                "postal_code": "571201",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        la_data = res.data["linked_account"]
        self.assertEqual(la_data["razorpay_account_id"], "acc_owner_30")
        self.assertEqual(la_data["status"], LinkedAccountStatus.ACTIVE)
        self.assertTrue(la_data["transfers_enabled"])
        self.assertTrue(la_data["can_receive_transfers"])
        # Masked bank summary only — raw account number must never appear!
        self.assertEqual(la_data["masked_account_number"], "****9012")
        self.assertNotIn("123456789012", str(res.data))

        # Status endpoint without live sync
        status_res = self.client.get("/api/owner/razorpay/status/?sync=false")
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)
        self.assertTrue(status_res.data["linked_account"]["can_receive_transfers"])

    @patch("apps.payments.services.linked_account_service.create_route_linked_account")
    def test_route_not_activated_reports_503_without_faking_account(
        self,
        mock_create_acc,
    ):
        fx = create_booking_fixtures("31")
        mock_create_acc.side_effect = RouteFeatureUnavailableError()

        self.client.force_authenticate(user=fx["owner"])
        res = self.client.post(
            "/api/owner/razorpay/onboard/",
            {
                "business_type": "individual",
                "pan": "ABCDE1234F",
                "street1": "10 Forest Ridge",
                "city": "Madikeri",
                "state": "Karnataka",
                "postal_code": "571201",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(res.data["error"]["code"], "RAZORPAY_ROUTE_UNAVAILABLE")
        linked = OwnerLinkedAccount.objects.get(owner=fx["owner"])
        self.assertIsNone(linked.razorpay_account_id)
        self.assertFalse(linked.transfers_enabled)

    def _setup_confirmed_booking_with_active_linked_account(self, suffix: str):
        fx = create_booking_fixtures(suffix, price_per_night_paise=1_000_000, nights=2)
        booking = fx["booking"]
        linked = OwnerLinkedAccount.objects.create(
            owner=fx["owner"],
            razorpay_account_id=f"acc_active_{suffix}",
            status=LinkedAccountStatus.ACTIVE,
            provider_status="activated",
            transfers_enabled=True,
            idempotency_key=f"la_idem_{suffix}",
            onboarded_at=timezone.now(),
        )
        order = PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id=f"order_trf_{suffix}",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_trf_{booking.id}",
        )
        finalize_payment_from_provider(
            order=order,
            provider_payment={
                "id": f"pay_trf_{suffix}",
                "order_id": f"order_trf_{suffix}",
                "amount": booking.total_amount_paise,
                "currency": "INR",
                "status": "captured",
            },
            verified_source=True,
        )
        booking.refresh_from_db()
        commission = CommissionRecord.objects.get(booking=booking)
        return fx, booking, linked, commission

    @patch("apps.payments.services.transfer_service.create_transfer_from_payment")
    def test_duplicate_transfer_prevention_and_transfer_failure_handling(
        self,
        mock_create_transfer,
    ):
        _, booking, _, commission = (
            self._setup_confirmed_booking_with_active_linked_account("32")
        )
        with transaction.atomic():
            commission = mark_commission_earned(commission)

        t1 = ensure_owner_transfer_scheduled(
            commission_record=commission,
            eligible_at=timezone.now() - timedelta(minutes=1),
        )
        t2 = ensure_owner_transfer_scheduled(
            commission_record=commission,
            eligible_at=timezone.now() - timedelta(minutes=1),
        )
        self.assertIsNotNone(t1)
        self.assertEqual(t1.id, t2.id)
        # ₹20,000 gross (2,000,000 paise) <= ₹80,000 -> 10% commission (200,000), 90% owner share (1,800,000)
        self.assertEqual(t1.amount_paise, 1_800_000)

        # Simulate provider rejection -> records FAILED without faking transfer ID
        mock_create_transfer.side_effect = PaymentProviderValidationError(
            "Insufficient unsettled balance"
        )
        res_fail = process_owner_transfer(t1.id)
        self.assertIsNone(res_fail)
        t1.refresh_from_db()
        self.assertEqual(t1.status, TransferStatus.FAILED)
        self.assertIsNone(t1.razorpay_transfer_id)
        self.assertIn("Insufficient", t1.failure_reason)

    @patch("apps.payments.services.reversal_service.reverse_razorpay_transfer")
    @patch("apps.payments.tasks.process_transfer_reversal_task.delay")
    @patch("apps.payments.tasks.process_refund_task.delay")
    def test_transfer_and_refund_race_and_transfer_reversal_processing(
        self,
        mock_refund_delay,
        mock_reversal_delay,
        mock_reverse_api,
    ):
        _, booking, _, commission = (
            self._setup_confirmed_booking_with_active_linked_account("33")
        )
        with transaction.atomic():
            commission = mark_commission_earned(commission)

        transfer = ensure_owner_transfer_scheduled(
            commission_record=commission,
            eligible_at=timezone.now() - timedelta(minutes=1),
        )
        # Simulate transfer in PROCESSING state while a refund voids the commission concurrently!
        OwnerTransfer.objects.filter(pk=transfer.id).update(
            status=TransferStatus.PROCESSING,
            attempt_count=1,
            last_attempt_at=timezone.now(),
        )

        with transaction.atomic():
            refund = schedule_full_refund(
                payment=commission.payment,
                reason=RefundReason.GUEST_CANCELLATION,
            )

        commission.refresh_from_db()
        self.assertEqual(commission.status, CommissionStatus.VOIDED)

        # Now the in-flight transfer finishes upstream on Razorpay -> apply_provider_transfer_state
        # detects the voided commission/refund race and automatically creates a TransferReversal!
        updated_transfer = apply_provider_transfer_state(
            transfer_id=transfer.id,
            provider_transfer={
                "id": "trf_race_33",
                "status": "processed",
                "settlement_status": "pending",
                "amount": transfer.amount_paise,
            },
        )
        self.assertEqual(updated_transfer.status, TransferStatus.PROCESSED)
        reversal = TransferReversal.objects.get(transfer=updated_transfer)
        self.assertEqual(reversal.refund_id, refund.id)
        self.assertEqual(reversal.status, TransferReversalStatus.PENDING)

        # Execute TransferReversal -> marks reversal PROCESSED and transfer REVERSED
        mock_reverse_api.return_value = {
            "id": "trfrev_33",
            "transfer_id": "trf_race_33",
            "amount": transfer.amount_paise,
        }
        processed_rev = process_transfer_reversal(reversal.id)
        self.assertIsNotNone(processed_rev)
        self.assertEqual(processed_rev.status, TransferReversalStatus.PROCESSED)
        self.assertEqual(processed_rev.razorpay_reversal_id, "trfrev_33")

        updated_transfer.refresh_from_db()
        self.assertEqual(updated_transfer.status, TransferStatus.REVERSED)
        self.assertIsNotNone(updated_transfer.reversed_at)

    @patch("apps.payments.services.transfer_service.fetch_razorpay_transfer")
    @patch("apps.payments.services.transfer_service.create_transfer_from_payment")
    @patch("apps.payments.services.refund_service.fetch_payment_refunds")
    def test_celery_periodic_tasks_and_interrupted_operation_recovery(
        self,
        mock_fetch_refunds,
        mock_create_transfer,
        mock_fetch_transfer,
    ):
        # 1. Booking completion + eligible transfer processing + settlement reconciliation
        _, booking, _, commission = (
            self._setup_confirmed_booking_with_active_linked_account("34")
        )
        # Move check-in/check-out into the past so booking qualifies for completion
        past_in = timezone.localdate() - timedelta(days=4)
        past_out = timezone.localdate() - timedelta(days=2)
        Booking.objects.filter(pk=booking.pk).update(
            check_in_date=past_in,
            check_out_date=past_out,
        )

        completed = complete_finished_bookings_task()
        self.assertEqual(completed, 1)

        booking.refresh_from_db()
        commission.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.COMPLETED)
        self.assertEqual(commission.status, CommissionStatus.EARNED)

        mock_create_transfer.return_value = [
            {
                "id": "trf_celery_34",
                "status": "processed",
                "settlement_status": "pending",
                "amount": commission.owner_share_paise,
            }
        ]
        transferred_count = process_eligible_owner_transfers_task()
        self.assertEqual(transferred_count, 1)

        transfer = OwnerTransfer.objects.get(commission_record=commission)
        self.assertEqual(transfer.status, TransferStatus.PROCESSED)
        self.assertEqual(transfer.settlement_status, SettlementStatus.PENDING)

        # Age `updated_at` so transfer settlement reconciliation picks it up
        OwnerTransfer.objects.filter(pk=transfer.id).update(
            updated_at=timezone.now() - timedelta(minutes=20)
        )
        mock_fetch_transfer.return_value = {
            "id": "trf_celery_34",
            "status": "processed",
            "settlement_status": "settled",
            "recipient_settlement_id": "setl_34",
            "amount": commission.owner_share_paise,
        }
        rec_stats = reconcile_transfers_and_reversals_task()
        self.assertEqual(rec_stats["reconciled_transfers"], 1)
        transfer.refresh_from_db()
        self.assertEqual(transfer.settlement_status, SettlementStatus.SETTLED)
        self.assertEqual(transfer.razorpay_settlement_id, "setl_34")

        # 2. Interrupted PROCESSING refund recovery via Celery periodic task
        fx_rf = create_booking_fixtures("35")
        b_rf = fx_rf["booking"]
        ord_rf = PaymentOrder.objects.create(
            booking=b_rf,
            razorpay_order_id="order_rf_35",
            receipt=f"nst_bk_{b_rf.id}_1",
            amount_paise=b_rf.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_rf_{b_rf.id}",
        )
        res_rf = finalize_payment_from_provider(
            order=ord_rf,
            provider_payment={
                "id": "pay_rf_35",
                "order_id": "order_rf_35",
                "amount": b_rf.total_amount_paise,
                "currency": "INR",
                "status": "captured",
            },
            verified_source=True,
        )
        stale_refund = Refund.objects.create(
            payment=res_rf["payment"],
            amount_paise=b_rf.total_amount_paise,
            reason=RefundReason.GUEST_CANCELLATION,
            status=RefundStatus.PROCESSING,
            idempotency_key=f"rzp_refund_pay_{res_rf['payment'].id}",
            attempt_count=1,
            last_attempt_at=timezone.now() - timedelta(minutes=3),
            next_retry_at=timezone.now() - timedelta(seconds=10),
        )
        mock_fetch_refunds.return_value = [
            {
                "id": "rfnd_celery_35",
                "payment_id": "pay_rf_35",
                "amount": b_rf.total_amount_paise,
                "status": "processed",
                "notes": {"idempotency_key": stale_refund.idempotency_key},
            }
        ]
        recovered_refunds = process_and_reconcile_refunds_task()
        self.assertEqual(recovered_refunds, 1)
        stale_refund.refresh_from_db()
        self.assertEqual(stale_refund.status, RefundStatus.PROCESSED)

        # 3. Failed/unprocessed webhook recovery via Celery periodic task
        wh = RazorpayWebhookEvent.objects.create(
            event_id="evt_recover_35",
            event_type="settlement.processed",
            payload={
                "event": "settlement.processed",
                "payload": {"settlement": {"entity": {"id": "setl_34"}}},
            },
            signature_valid=True,
            processed=False,
            processing_attempts=1,
            last_error="Temporary DB hitch",
            next_retry_at=timezone.now() - timedelta(seconds=5),
        )
        RazorpayWebhookEvent.objects.filter(pk=wh.id).update(
            received_at=timezone.now() - timedelta(seconds=30)
        )
        recovered_wh = recover_unprocessed_webhooks_task()
        self.assertEqual(recovered_wh, 1)
        wh.refresh_from_db()
        self.assertTrue(wh.processed)

    @patch("apps.payments.services.payment_service.fetch_order_payments")
    def test_payment_reconciliation_recovers_lost_checkout_callback(
        self,
        mock_fetch_order_payments,
    ):
        fx = create_booking_fixtures("36")
        booking = fx["booking"]
        order = PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id="order_lost_cb_36",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_lost_{booking.id}",
        )
        PaymentOrder.objects.filter(pk=order.id).update(
            updated_at=timezone.now() - timedelta(minutes=2)
        )

        mock_fetch_order_payments.return_value = [
            {
                "id": "pay_lost_cb_36",
                "order_id": "order_lost_cb_36",
                "amount": booking.total_amount_paise,
                "currency": "INR",
                "status": "captured",
                "method": "upi",
            }
        ]

        stats = reconcile_payments_and_orders_task()
        self.assertEqual(stats["synced_order_payments"], 1)

        booking.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertEqual(order.status, PaymentOrderStatus.PAID)
