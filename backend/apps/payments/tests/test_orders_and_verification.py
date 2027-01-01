from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from unittest.mock import patch

from django.db import close_old_connections
from django.test import TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.bookings.models import Booking, BookingStatus, CheckoutLockout
from apps.bookings.services.hold_service import build_hold_keys
from apps.bookings.services.lockout_service import record_checkout_failure
from apps.bookings.tasks import expire_booking_holds
from apps.core.redis_client import get_redis_client, reset_redis_client
from apps.payments.models import (
    CommissionRecord,
    CommissionStatus,
    Payment,
    PaymentOrder,
    PaymentOrderStatus,
    PaymentStatus,
    PaymentVerificationStatus,
    Refund,
    RefundReason,
    RefundStatus,
)
from apps.payments.services.exceptions import PaymentGatewayTimeoutError
from apps.payments.services.payment_service import finalize_payment_from_provider
from apps.payments.services.razorpay_client import reset_razorpay_client
from .helpers import (
    TEST_FERNET_KEY,
    TEST_RAZORPAY_KEY_ID,
    TEST_RAZORPAY_KEY_SECRET,
    TEST_RAZORPAY_WEBHOOK_SECRET,
    TEST_REDIS_URL,
    create_booking_fixtures,
    make_checkout_signature,
)


@override_settings(
    REDIS_URL=TEST_REDIS_URL,
    RAZORPAY_KEY_ID=TEST_RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET=TEST_RAZORPAY_KEY_SECRET,
    RAZORPAY_WEBHOOK_SECRET=TEST_RAZORPAY_WEBHOOK_SECRET,
    BANK_ENCRYPTION_KEY=TEST_FERNET_KEY,
)
class OrderAndVerificationTests(TransactionTestCase):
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

    @patch("apps.payments.services.order_service.create_razorpay_order")
    def test_order_creation_and_repeated_request_reuse(self, mock_create_order):
        fx = create_booking_fixtures("01", price_per_night_paise=500_000, nights=2)
        booking = fx["booking"]
        mock_create_order.return_value = {
            "id": "order_test_001",
            "amount": 1_000_000,
            "currency": "INR",
            "status": "created",
            "receipt": f"nst_bk_{booking.id}_1",
        }

        self.client.force_authenticate(user=fx["guest"])
        res1 = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id},
            format="json",
        )
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data["booking_id"], booking.id)
        self.assertEqual(res1.data["razorpay_order_id"], "order_test_001")
        self.assertEqual(res1.data["razorpay_key_id"], TEST_RAZORPAY_KEY_ID)
        self.assertEqual(res1.data["amount"], 1_000_000)
        self.assertEqual(res1.data["currency"], "INR")

        # Repeated order creation request reuses existing CREATED order without hitting Razorpay again
        res2 = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id},
            format="json",
        )
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data["razorpay_order_id"], "order_test_001")
        self.assertEqual(mock_create_order.call_count, 1)
        self.assertEqual(PaymentOrder.objects.filter(booking=booking).count(), 1)

    @patch("apps.payments.services.order_service.fetch_razorpay_orders_by_receipt")
    @patch("apps.payments.services.order_service.create_razorpay_order")
    def test_order_creation_timeout_reconciles_by_receipt_on_retry(
        self,
        mock_create_order,
        mock_fetch_by_receipt,
    ):
        fx = create_booking_fixtures("02")
        booking = fx["booking"]

        # First call times out, and immediate receipt check also fails
        mock_create_order.side_effect = PaymentGatewayTimeoutError()
        mock_fetch_by_receipt.side_effect = PaymentGatewayTimeoutError()

        self.client.force_authenticate(user=fx["guest"])
        res_timeout = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id},
            format="json",
        )
        self.assertEqual(res_timeout.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        pending = PaymentOrder.objects.get(booking=booking)
        self.assertEqual(pending.status, PaymentOrderStatus.PENDING)

        # Second call reconciles the order by receipt without calling create_razorpay_order again!
        mock_create_order.reset_mock()
        mock_fetch_by_receipt.side_effect = None
        mock_fetch_by_receipt.return_value = [
            {
                "id": "order_recovered_002",
                "receipt": pending.receipt,
                "amount": booking.total_amount_paise,
                "currency": "INR",
                "status": "created",
            }
        ]

        res_ok = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id},
            format="json",
        )
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertEqual(res_ok.data["razorpay_order_id"], "order_recovered_002")
        mock_create_order.assert_not_called()

    def test_unauthorized_and_policy_unaccepted_booking_payment_rejected(self):
        fx = create_booking_fixtures("03", policy_accepted=False)
        booking = fx["booking"]

        # Unauthenticated
        unauth = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id},
            format="json",
        )
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        # Different guest
        self.client.force_authenticate(user=fx["other_guest"])
        wrong_guest = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id},
            format="json",
        )
        self.assertEqual(wrong_guest.status_code, status.HTTP_403_FORBIDDEN)

        # Property owner trying to pay
        self.client.force_authenticate(user=fx["owner"])
        owner_pay = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id},
            format="json",
        )
        self.assertEqual(owner_pay.status_code, status.HTTP_403_FORBIDDEN)

        # Booking guest without accepting cancellation policy
        self.client.force_authenticate(user=fx["guest"])
        no_policy = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id},
            format="json",
        )
        self.assertEqual(no_policy.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(no_policy.data["error"]["code"], "CANCELLATION_POLICY_REQUIRED")

    @patch("apps.payments.tasks.process_refund_task.delay")
    @patch("apps.payments.services.payment_service.fetch_razorpay_payment")
    def test_payment_amount_tampering_rejected(self, mock_fetch_payment, mock_refund_delay):
        fx = create_booking_fixtures("04", price_per_night_paise=500_000, nights=2)
        booking = fx["booking"]

        # Client attempting to submit amount on order creation is rejected by serializer
        self.client.force_authenticate(user=fx["guest"])
        client_tamper = self.client.post(
            "/api/payments/orders/",
            {"booking_id": booking.id, "amount": 100},
            format="json",
        )
        self.assertEqual(client_tamper.status_code, status.HTTP_400_BAD_REQUEST)

        # Provider returning tampered captured amount during verification is rejected & queued for refund
        order = PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id="order_tamper_04",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_tamper_{booking.id}",
        )
        sig = make_checkout_signature("order_tamper_04", "pay_tamper_04")
        mock_fetch_payment.return_value = {
            "id": "pay_tamper_04",
            "order_id": "order_tamper_04",
            "amount": 50_000,  # Tampered (expected 1,000,000)
            "currency": "INR",
            "status": "captured",
            "method": "upi",
        }

        res = self.client.post(
            "/api/payments/verify/",
            {
                "booking_id": booking.id,
                "razorpay_order_id": order.razorpay_order_id,
                "razorpay_payment_id": "pay_tamper_04",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res.data["error"]["code"], "PAYMENT_AMOUNT_MISMATCH")
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.HOLD)

        payment = Payment.objects.get(razorpay_payment_id="pay_tamper_04")
        self.assertEqual(payment.verification_status, PaymentVerificationStatus.FAILED)
        self.assertTrue(
            Refund.objects.filter(
                payment=payment,
                reason=RefundReason.BOOKING_UNFULFILLABLE,
            ).exists()
        )
        mock_refund_delay.assert_called_once()

    def test_invalid_payment_signature_rejected(self):
        fx = create_booking_fixtures("05")
        booking = fx["booking"]
        PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id="order_sig_05",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_sig_{booking.id}",
        )

        self.client.force_authenticate(user=fx["guest"])
        res = self.client.post(
            "/api/payments/verify/",
            {
                "booking_id": booking.id,
                "razorpay_order_id": "order_sig_05",
                "razorpay_payment_id": "pay_sig_05",
                "razorpay_signature": "forged_invalid_signature",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res.data["error"]["code"], "INVALID_PAYMENT_SIGNATURE")
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.HOLD)

    @patch("apps.payments.services.payment_service.fetch_razorpay_payment")
    def test_authorized_uncaptured_payment_remains_pending_and_does_not_confirm(
        self,
        mock_fetch_payment,
    ):
        fx = create_booking_fixtures("06")
        booking = fx["booking"]
        PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id="order_auth_06",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_auth_{booking.id}",
        )
        sig = make_checkout_signature("order_auth_06", "pay_auth_06")
        mock_fetch_payment.return_value = {
            "id": "pay_auth_06",
            "order_id": "order_auth_06",
            "amount": booking.total_amount_paise,
            "currency": "INR",
            "status": "authorized",
            "method": "card",
        }

        self.client.force_authenticate(user=fx["guest"])
        res = self.client.post(
            "/api/payments/verify/",
            {
                "booking_id": booking.id,
                "razorpay_order_id": "order_auth_06",
                "razorpay_payment_id": "pay_auth_06",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_202_ACCEPTED)
        self.assertEqual(res.data["booking_status"], BookingStatus.HOLD)
        self.assertEqual(res.data["payment_status"], PaymentStatus.AUTHORIZED)

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.HOLD)
        self.assertFalse(CommissionRecord.objects.filter(booking=booking).exists())

    @patch("apps.payments.tasks.send_booking_confirmation_notification_task.delay")
    @patch("apps.payments.services.payment_service.fetch_razorpay_payment")
    def test_multiple_payment_attempts_captured_confirmation_and_duplicate_verify(
        self,
        mock_fetch_payment,
        mock_notify_delay,
    ):
        fx = create_booking_fixtures("07")
        booking = fx["booking"]
        record_checkout_failure(fx["guest"])  # 1 prior failure before confirmation

        order = PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id="order_cap_07",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_cap_{booking.id}",
        )

        # Attempt 1: Failed payment -> recorded, hold remains active, lockout NOT incremented
        finalize_payment_from_provider(
            order=order,
            provider_payment={
                "id": "pay_failed_attempt_1",
                "order_id": "order_cap_07",
                "amount": booking.total_amount_paise,
                "currency": "INR",
                "status": "failed",
                "error_description": "Bank declined",
            },
            verified_source=True,
        )
        booking.refresh_from_db()
        order.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.HOLD)
        self.assertEqual(order.status, PaymentOrderStatus.ATTEMPTED)
        self.assertEqual(
            CheckoutLockout.objects.get(user=fx["guest"]).consecutive_failures,
            1,
        )

        # Attempt 2: Captured payment -> confirms booking, creates commission, resets lockout, releases Redis locks
        sig = make_checkout_signature("order_cap_07", "pay_captured_2")
        mock_fetch_payment.return_value = {
            "id": "pay_captured_2",
            "order_id": "order_cap_07",
            "amount": booking.total_amount_paise,
            "currency": "INR",
            "status": "captured",
            "method": "upi",
            "fee": 23600,
            "tax": 3600,
        }

        self.client.force_authenticate(user=fx["guest"])
        res = self.client.post(
            "/api/payments/verify/",
            {
                "booking_id": booking.id,
                "razorpay_order_id": "order_cap_07",
                "razorpay_payment_id": "pay_captured_2",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["booking_status"], BookingStatus.CONFIRMED)

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertIsNotNone(booking.confirmed_at)

        # Redis nightly locks released after commit
        for key in build_hold_keys(
            booking.property_id,
            booking.check_in_date,
            booking.check_out_date,
        ):
            self.assertIsNone(self.redis.get(key))

        # Checkout lockout counter reset
        self.assertEqual(
            CheckoutLockout.objects.get(user=fx["guest"]).consecutive_failures,
            0,
        )

        commission = CommissionRecord.objects.get(booking=booking)
        self.assertEqual(commission.status, CommissionStatus.PENDING)
        self.assertEqual(commission.payment.gateway_fee_paise, 23600)
        mock_notify_delay.assert_called_once_with(booking.id)

        # Duplicate verification request is idempotent
        dup_res = self.client.post(
            "/api/payments/verify/",
            {
                "booking_id": booking.id,
                "razorpay_order_id": "order_cap_07",
                "razorpay_payment_id": "pay_captured_2",
                "razorpay_signature": sig,
            },
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_200_OK)
        self.assertEqual(CommissionRecord.objects.filter(booking=booking).count(), 1)

        # Payment status API reflects confirmed state and restricted access
        status_res = self.client.get(f"/api/payments/bookings/{booking.id}/")
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)
        self.assertEqual(status_res.data["booking_status"], BookingStatus.CONFIRMED)
        self.assertEqual(status_res.data["payment_status"], PaymentStatus.CAPTURED)
        self.assertFalse(status_res.data["can_retry_payment"])

        self.client.force_authenticate(user=fx["other_guest"])
        forbidden_status = self.client.get(f"/api/payments/bookings/{booking.id}/")
        self.assertEqual(forbidden_status.status_code, status.HTTP_403_FORBIDDEN)

    @patch("apps.payments.tasks.process_refund_task.delay")
    def test_late_captured_payment_and_duplicate_captured_payment_refunded(
        self,
        mock_refund_delay,
    ):
        # 1. Late captured payment on expired booking
        fx_late = create_booking_fixtures("08")
        late_booking = fx_late["booking"]
        late_booking.hold_expires_at = timezone.now() - timedelta(seconds=10)
        late_booking.save(update_fields=["hold_expires_at"])

        late_order = PaymentOrder.objects.create(
            booking=late_booking,
            razorpay_order_id="order_late_08",
            receipt=f"nst_bk_{late_booking.id}_1",
            amount_paise=late_booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_late_{late_booking.id}",
        )

        outcome_late = finalize_payment_from_provider(
            order=late_order,
            provider_payment={
                "id": "pay_late_08",
                "order_id": "order_late_08",
                "amount": late_booking.total_amount_paise,
                "currency": "INR",
                "status": "captured",
            },
            verified_source=True,
        )
        self.assertEqual(outcome_late["outcome"], "LATE_PAYMENT_REFUNDED")
        late_booking.refresh_from_db()
        self.assertEqual(late_booking.status, BookingStatus.EXPIRED)
        late_refund = Refund.objects.get(payment__razorpay_payment_id="pay_late_08")
        self.assertEqual(late_refund.reason, RefundReason.LATE_PAYMENT)
        self.assertEqual(late_refund.status, RefundStatus.PENDING)

        # 2. Duplicate captured payment on already confirmed booking
        fx_dup = create_booking_fixtures("09")
        dup_booking = fx_dup["booking"]
        dup_order = PaymentOrder.objects.create(
            booking=dup_booking,
            razorpay_order_id="order_dup_09",
            receipt=f"nst_bk_{dup_booking.id}_1",
            amount_paise=dup_booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_dup_{dup_booking.id}",
        )

        first_res = finalize_payment_from_provider(
            order=dup_order,
            provider_payment={
                "id": "pay_first_09",
                "order_id": "order_dup_09",
                "amount": dup_booking.total_amount_paise,
                "currency": "INR",
                "status": "captured",
            },
            verified_source=True,
        )
        self.assertEqual(first_res["outcome"], "CONFIRMED")

        second_res = finalize_payment_from_provider(
            order=dup_order,
            provider_payment={
                "id": "pay_second_09",
                "order_id": "order_dup_09",
                "amount": dup_booking.total_amount_paise,
                "currency": "INR",
                "status": "captured",
            },
            verified_source=True,
        )
        self.assertEqual(second_res["outcome"], "DUPLICATE_PAYMENT_REFUNDED")
        dup_booking.refresh_from_db()
        self.assertEqual(dup_booking.status, BookingStatus.CONFIRMED)

        # Valid commission for first payment is NOT voided when duplicate payment is refunded!
        commission = CommissionRecord.objects.get(booking=dup_booking)
        self.assertEqual(commission.status, CommissionStatus.PENDING)
        self.assertEqual(commission.payment.razorpay_payment_id, "pay_first_09")

        dup_refund = Refund.objects.get(payment__razorpay_payment_id="pay_second_09")
        self.assertEqual(dup_refund.reason, RefundReason.DUPLICATE_PAYMENT)

    @patch("apps.payments.tasks.process_refund_task.delay")
    def test_concurrent_booking_expiration_and_payment_confirmation_race(
        self,
        mock_refund_delay,
    ):
        fx = create_booking_fixtures("10")
        booking = fx["booking"]
        # Position hold_expires_at right at current timestamp so expire_booking_holds competes
        Booking.objects.filter(pk=booking.pk).update(
            hold_expires_at=timezone.now() - timedelta(milliseconds=10)
        )
        order = PaymentOrder.objects.create(
            booking=booking,
            razorpay_order_id="order_race_10",
            receipt=f"nst_bk_{booking.id}_1",
            amount_paise=booking.total_amount_paise,
            status=PaymentOrderStatus.CREATED,
            idempotency_key=f"idem_race_{booking.id}",
        )

        def run_expire():
            close_old_connections()
            try:
                return expire_booking_holds()
            finally:
                close_old_connections()

        def run_confirm():
            close_old_connections()
            try:
                return finalize_payment_from_provider(
                    order=order,
                    provider_payment={
                        "id": "pay_race_10",
                        "order_id": "order_race_10",
                        "amount": booking.total_amount_paise,
                        "currency": "INR",
                        "status": "captured",
                    },
                    verified_source=True,
                )["outcome"]
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(run_expire)
            f2 = pool.submit(run_confirm)
            f1.result()
            outcome = f2.result()

        booking.refresh_from_db()
        # Because hold_expires_at was already past, booking deterministically transitions to EXPIRED
        # and captured payment gets a LATE_PAYMENT refund without double-expiring!
        self.assertEqual(booking.status, BookingStatus.EXPIRED)
        self.assertEqual(outcome, "LATE_PAYMENT_REFUNDED")
        self.assertTrue(
            Refund.objects.filter(
                payment__razorpay_payment_id="pay_race_10",
                reason=RefundReason.LATE_PAYMENT,
            ).exists()
        )
        self.assertEqual(
            CheckoutLockout.objects.get(user=fx["guest"]).consecutive_failures,
            1,
        )
