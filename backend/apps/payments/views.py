from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .permissions import IsOwnerUser
from .serializers import (
    OwnerRazorpayOnboardSerializer,
    PaymentOrderCreateSerializer,
    PaymentVerifySerializer,
)
from .services.exceptions import PaymentServiceError
from .services.linked_account_service import (
    get_owner_linked_account_status,
    onboard_owner_linked_account,
)
from .services.order_service import create_or_reuse_payment_order
from .services.payment_service import (
    get_booking_payment_status,
    verify_checkout_payment,
)
from .services.webhook_service import ingest_razorpay_webhook


def _payment_error_response(exc: PaymentServiceError) -> Response:
    payload = {
        "error": {
            "code": exc.code,
            "message": exc.message,
        }
    }
    if exc.meta:
        payload["error"]["meta"] = exc.meta
    return Response(payload, status=exc.status_code)


class PaymentOrderCreateView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "payment_order"

    def post(self, request):
        serializer = PaymentOrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        try:
            order_payload = create_or_reuse_payment_order(
                booking_id=data["booking_id"],
                user=request.user,
                cancellation_policy_accepted=data.get("cancellation_policy_accepted"),
            )
        except PaymentServiceError as exc:
            return _payment_error_response(exc)

        return Response(order_payload, status=status.HTTP_200_OK)


class PaymentVerifyView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_scope = "payment_verify"

    def post(self, request):
        serializer = PaymentVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        try:
            result = verify_checkout_payment(
                booking_id=data["booking_id"],
                razorpay_order_id=data["razorpay_order_id"],
                razorpay_payment_id=data["razorpay_payment_id"],
                razorpay_signature=data["razorpay_signature"],
                user=request.user,
            )
        except PaymentServiceError as exc:
            return _payment_error_response(exc)

        booking = result["booking"]
        payment = result["payment"]
        outcome = result["outcome"]

        if outcome == "PAYMENT_PENDING_CAPTURE":
            return Response(
                {
                    "message": "Payment is authorized and awaiting capture confirmation.",
                    "booking_id": booking.id,
                    "booking_status": booking.status,
                    "payment_status": payment.status,
                    "verification_status": payment.verification_status,
                    "razorpay_payment_id": payment.razorpay_payment_id,
                    "confirmed_at": booking.confirmed_at,
                },
                status=status.HTTP_202_ACCEPTED,
            )

        return Response(
            {
                "message": "Payment verified and booking confirmed.",
                "booking_id": booking.id,
                "booking_status": booking.status,
                "payment_status": payment.status,
                "verification_status": payment.verification_status,
                "razorpay_payment_id": payment.razorpay_payment_id,
                "confirmed_at": booking.confirmed_at,
                "duplicate_payment_refund_scheduled": (
                    outcome == "DUPLICATE_PAYMENT_REFUNDED"
                ),
            },
            status=status.HTTP_200_OK,
        )


class BookingPaymentStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, booking_id: int):
        try:
            status_payload = get_booking_payment_status(
                booking_id=booking_id,
                user=request.user,
            )
        except PaymentServiceError as exc:
            return _payment_error_response(exc)

        return Response(
            {
                **status_payload,
                "amount": status_payload["amount_paise"],
            },
            status=status.HTTP_200_OK,
        )


class RazorpayWebhookView(APIView):
    """
    Razorpay webhook receiver authenticated strictly via `X-Razorpay-Signature`
    against the raw request body. Exempt from JWT auth and anonymous rate limits.
    """

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = []

    def post(self, request):
        raw_body = request.body
        signature = request.headers.get("X-Razorpay-Signature", "")
        event_id = request.headers.get("X-Razorpay-Event-Id", "")

        try:
            event_obj, created = ingest_razorpay_webhook(
                raw_body=raw_body,
                signature=signature,
                event_id=event_id,
            )
        except PaymentServiceError as exc:
            return _payment_error_response(exc)

        return Response(
            {
                "status": "received",
                "event_id": event_obj.event_id,
                "duplicate": not created,
            },
            status=status.HTTP_200_OK,
        )


class OwnerRazorpayOnboardView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerUser]
    throttle_scope = "owner_onboard"

    def post(self, request):
        serializer = OwnerRazorpayOnboardSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            account_status = onboard_owner_linked_account(
                owner=request.user,
                kyc_data=serializer.validated_data,
            )
        except PaymentServiceError as exc:
            return _payment_error_response(exc)

        return Response(
            {
                "message": "Razorpay Linked Account onboarding submitted.",
                "linked_account": account_status,
            },
            status=status.HTTP_200_OK,
        )


class OwnerRazorpayStatusView(APIView):
    permission_classes = [IsAuthenticated, IsOwnerUser]

    def get(self, request):
        sync_param = str(request.query_params.get("sync", "true")).lower()
        should_sync = sync_param not in ("0", "false", "no")

        try:
            account_status = get_owner_linked_account_status(
                owner=request.user,
                sync_with_provider=should_sync,
            )
        except PaymentServiceError as exc:
            return _payment_error_response(exc)

        return Response(
            {"linked_account": account_status},
            status=status.HTTP_200_OK,
        )
