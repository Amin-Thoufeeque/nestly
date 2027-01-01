import json
from datetime import datetime, time, timedelta
from decimal import Decimal
from unittest.mock import patch
from zoneinfo import ZoneInfo

from django.db import transaction
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.bookings.models import BookingStatus, CheckoutLockout
from apps.core.redis_client import get_redis_client, reset_redis_client
from apps.payments.models import (
    CommissionRecord,
    CommissionStatus,
    Payment,
    PaymentOrder,
    PaymentOrderStatus,
    PaymentStatus,
    RazorpayWebhookEvent,
    Refund,
    RefundReason,
    RefundStatus,
)
from apps.payments.services.commission_service import calculate_commission_breakdown
from apps.payments.services.exceptions import PaymentGatewayTimeoutError
from apps.payments.services.payment_service import finalize_payment_from_provider
from apps.payments.services.razorpay_client import reset_razorpay_client
from apps.payments.services.refund_service import (
    cancel_booking_with_refund_policy,
    process_refund,
    schedule_full_refund,
)
from apps.payments.services.webhook_service import process_stored_webhook_event
from .helpers import (
    TEST_FERNET_KEY,
    TEST_RAZORPAY_KEY_ID,
    TEST_RAZORPAY_KEY_SECRET,
    TEST_RAZORPAY_WEBHOOK_SECRET,
    TEST_REDIS_URL,
    create_booking_fixtures,
    make_webhook_signature,
)

IST = ZoneInfo("Asia/Kolkata")


@override_settings(
    REDIS_URL=TEST_REDIS_URL,
    RAZORPAY_KEY_ID=TEST_RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET=TEST_RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET=TEST_RAZORPAY_WEBHOOK_SECRET,
    BANK_ENCRYPTION_KEY=TEST_FERNET_KEY,
)
class WebhooksCommissionsAndRefundsTests(TransactionTestCase):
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

    def test_commission_calculation_at_and_above_80000_inr(self):
        # Exactly ₹80,000 (8,000,000 paise) -> 10%
        at_threshold = calculate_commission_breakdown(8_000_000)
        self.assertEqual(at_threshold["rate_percent"], Decimal("10.00"))
        self.assertEqual(at_threshold["commission_amount_paise"], 800_000)
        self.assertEqual(at_threshold["owner_share_paise"], 7_200_000)
        self.assertEqual(
            at_threshold["commission_amount_paise"] + at_threshold["owner_share_paise"],
            8_000_000,
        )

        # Above ₹80,000 (8,000,001 paise & 10,000,000 paise) -> 20%
        just_above = calculate_commission_breakdown(8_000_001)
        self.assertEqual(just_above["rate_percent"], Decimal("20.00"))
        self.assertEqual(
            just_above["commission_amount_paise"] + just_above["owner_share_paise"],
            8_000_001,
        )

        high = calculate_commission_breakdown(10_000_000)
        self.assertEqual(high["rate_percent"], Decimal("20.00"))
        self.assertEqual(high["commission_amount_paise"], 2_000_000)
        self.assertEqual(high["owner_share_paise"], 8_000_000)

    @patch("apps.payments.tasks.send_booking_confirmation_notification_task.delay")
    @patch("apps.payments.tasks.process_webhook_event_task.delay")
    def test_webhook_signature_deduplication_and_out_of_order_delivery(
        self,
        mock_wh_delay,
        mock_notify_delay,
    ):
        fx = create_booking_fixtures("20")
        booking = fx["booking"]
        PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id="order_wh_20",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_wh_{booking.id}",
        )

        captured_payload = {
            "event": "payment.captured",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_wh_20",
                        "order_id": "order_wh_20",
                        "amount": booking.total_amount_paise,
                        "currency": "INR",
                        "status": "captured",
                        "method": "netbanking",
                    }
                }
            },
        }
        raw_captured = json.dumps(captured_payload).encode("utf-8")

        # Invalid signature rejected
        bad_res = self.client.post(
            "/api/payments/webhooks/razorpay/",
            data=raw_captured,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE="invalid_sig",
            HTTP_X_RAZORPAY_EVENT_ID="evt_captured_20",
        )
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(RazorpayWebhookEvent.objects.count(), 0)

        # Valid `payment.captured` webhook persisted and processed
        good_sig = make_webhook_signature(raw_captured)
        ok_res = self.client.post(
            "/api/payments/webhooks/razorpay/",
            data=raw_captured,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=good_sig,
            HTTP_X_RAZORPAY_EVENT_ID="evt_captured_20",
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        self.assertFalse(ok_res.data["duplicate"])

        event_obj = RazorpayWebhookEvent.objects.get(event_id="evt_captured_20")
        self.assertTrue(process_stored_webhook_event(event_obj.id))

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)

        # Duplicate delivery with same X-Razorpay-Event-Id is deduplicated
        dup_res = self.client.post(
            "/api/payments/webhooks/razorpay/",
            data=raw_captured,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=good_sig,
            HTTP_X_RAZORPAY_EVENT_ID="evt_captured_20",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_200_OK)
        self.assertTrue(dup_res.data["duplicate"])
        self.assertEqual(RazorpayWebhookEvent.objects.count(), 1)

        # Out-of-order delayed `payment.authorized` arriving AFTER `payment.captured`
        # must NEVER downgrade CAPTURED payment or CONFIRMED booking!
        authorized_payload = {
            "event": "payment.authorized",
            "payload": {
                "payment": {
                    "entity": {
                        "id": "pay_wh_20",
                        "order_id": "order_wh_20",
                        "amount": booking.total_amount_paise,
                        "currency": "INR",
                        "status": "authorized",
                        "method": "netbanking",
                    }
                }
            },
        }
        raw_auth = json.dumps(authorized_payload).encode("utf-8")
        auth_sig = make_webhook_signature(raw_auth)
        auth_res = self.client.post(
            "/api/payments/webhooks/razorpay/",
            data=raw_auth,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=auth_sig,
            HTTP_X_RAZORPAY_EVENT_ID="evt_authorized_20_late",
        )
        self.assertEqual(auth_res.status_code, status.HTTP_200_OK)
        late_event = RazorpayWebhookEvent.objects.get(event_id="evt_authorized_20_late")
        self.assertTrue(process_stored_webhook_event(late_event.id))

        payment = Payment.objects.get(razorpay_payment_id="pay_wh_20")
        booking.refresh_from_db()
        self.assertEqual(payment.status, PaymentStatus.CAPTURED)
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)

    def _confirm_booking_fixture(self, suffix: str, days_until_checkin: int = 10):
        fx = create_booking_fixtures(suffix, days_until_checkin=days_until_checkin)
        booking = fx["booking"]
        order = PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id=f"order_c_{suffix}",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_c_{booking.id}",
        )
        finalize_payment_from_provider(
            order=order,
            provider_payment={
                "id": f"pay_c_{suffix}",
                "order_id": f"order_c_{suffix}",
                "amount": booking.total_amount_paise,
                "currency": "INR",
                "status": "captured",
            },
            verified_source=True,
        )
        booking.refresh_from_db()
        return fx, booking

    @patch("apps.payments.tasks.process_refund_task.delay")
    def test_refundable_exact_72h_and_non_refundable_cancellations(
        self,
        mock_refund_delay,
    ):
        # 1. Refundable cancellation (> 72h before 10:00 AM IST check-in)
        fx1, b1 = self._confirm_booking_fixture("21", days_until_checkin=10)
        check_in_1 = datetime.combine(b1.check_in_date, time(10, 0), tzinfo=IST)
        cancelled_1, refund_1 = cancel_booking_with_refund_policy(
            booking_id=b1.id,
            user=fx1["guest"],
            cancelled_at=check_in_1 - timedelta(hours=96),
        )
        self.assertEqual(cancelled_1.status, BookingStatus.CANCELLED)
        self.assertTrue(cancelled_1.refund_eligible)
        self.assertIsNotNone(refund_1)
        self.assertEqual(refund_1.reason, RefundReason.GUEST_CANCELLATION)
        self.assertEqual(
            CommissionRecord.objects.get(booking=b1).status,
            CommissionStatus.VOIDED,
        )
        # Confirmed cancellation does NOT increment CheckoutLockout
        self.assertEqual(
            CheckoutLockout.objects.get(user=fx1["guest"]).consecutive_failures,
            0,
        )

        # 2. Exact 72 hours before 10:00 AM IST check-in -> qualifies for full refund!
        fx2, b2 = self._confirm_booking_fixture("22", days_until_checkin=10)
        check_in_2 = datetime.combine(b2.check_in_date, time(10, 0), tzinfo=IST)
        cancelled_2, refund_2 = cancel_booking_with_refund_policy(
            booking_id=b2.id,
            user=fx2["guest"],
            cancelled_at=check_in_2 - timedelta(hours=72),
        )
        self.assertTrue(cancelled_2.refund_eligible)
        self.assertIsNotNone(refund_2)
        self.assertEqual(
            CommissionRecord.objects.get(booking=b2).status,
            CommissionStatus.VOIDED,
        )

        # 3. Less than 72 hours before 10:00 AM IST check-in (71h 59m 59s) -> non-refundable!
        fx3, b3 = self._confirm_booking_fixture("23", days_until_checkin=5)
        check_in_3 = datetime.combine(b3.check_in_date, time(10, 0), tzinfo=IST)
        cancelled_3, refund_3 = cancel_booking_with_refund_policy(
            booking_id=b3.id,
            user=fx3["guest"],
            cancelled_at=check_in_3 - timedelta(hours=72) + timedelta(seconds=1),
        )
        self.assertEqual(cancelled_3.status, BookingStatus.CANCELLED)
        self.assertFalse(cancelled_3.refund_eligible)
        self.assertIsNone(refund_3)
        self.assertFalse(
            Refund.objects.filter(payment__order__booking=b3).exists()
        )
        # Commission retained and marked EARNED
        self.assertEqual(
            CommissionRecord.objects.get(booking=b3).status,
            CommissionStatus.EARNED,
        )

    @patch("apps.payments.services.refund_service.create_razorpay_refund")
    @patch("apps.payments.services.refund_service.fetch_payment_refunds")
    @patch("apps.payments.tasks.process_refund_task.delay")
    def test_duplicate_refund_prevention_and_timeout_reconciliation(
        self,
        mock_refund_delay,
        mock_fetch_refunds,
        mock_create_refund,
    ):
        fx, booking = self._confirm_booking_fixture("24")
        payment = Payment.objects.get(order__booking=booking)

        with transaction.atomic():
            r1 = schedule_full_refund(
                payment=payment,
                reason=RefundReason.GUEST_CANCELLATION,
            )
            r2 = schedule_full_refund(
                payment=payment,
                reason=RefundReason.GUEST_CANCELLATION,
            )
        self.assertEqual(r1.id, r2.id)
        self.assertEqual(Refund.objects.filter(payment=payment).count(), 1)

        # First refund attempt experiences an ambiguous network timeout!
        mock_create_refund.side_effect = PaymentGatewayTimeoutError()
        res_timeout = process_refund(r1.id)
        self.assertIsNone(res_timeout)

        r1.refresh_from_db()
        payment.refresh_from_db()
        self.assertEqual(r1.status, RefundStatus.PROCESSING)
        self.assertEqual(r1.attempt_count, 1)
        self.assertIsNotNone(r1.next_retry_at)
        # Payment must NOT be marked REFUNDED without provider confirmation!
        self.assertEqual(payment.status, PaymentStatus.CAPTURED)

        # Advance retry window and reconcile: provider actually processed the refund during timeout!
        Refund.objects.filter(pk=r1.id).update(
            next_retry_at=timezone.now() - timedelta(seconds=5),
            last_attempt_at=timezone.now() - timedelta(minutes=1),
        )
        mock_create_refund.reset_mock()
        mock_fetch_refunds.return_value = [
            {
                "id": "rfnd_recovered_24",
                "payment_id": payment.razorpay_payment_id,
                "amount": payment.amount_paise,
                "status": "processed",
                "notes": {"idempotency_key": r1.idempotency_key},
            }
        ]

        reconciled = process_refund(r1.id)
        self.assertIsNotNone(reconciled)
        # Must NOT blindly submit a second create_razorpay_refund request!
        mock_create_refund.assert_not_called()

        r1.refresh_from_db()
        payment.refresh_from_db()
        self.assertEqual(r1.status, RefundStatus.PROCESSED)
        self.assertEqual(r1.razorpay_refund_id, "rfnd_recovered_24")
        self.assertEqual(payment.status, PaymentStatus.REFUNDED)
