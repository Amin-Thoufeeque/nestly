from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import BookingHoldCreateSerializer, BookingHoldSerializer
from .services.booking_service import (
    cancel_booking_hold,
    create_booking_hold,
    get_booking_for_user,
)
from .services.exceptions import BookingServiceError


def _service_error_response(exc: BookingServiceError) -> Response:
    payload = {
        "error": {
            "code": exc.code,
            "message": exc.message,
        }
    }
    if exc.meta:
        payload["error"]["meta"] = exc.meta
    return Response(payload, status=exc.status_code)


class CreateBookingHoldView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = BookingHoldCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data
        try:
            booking = create_booking_hold(
                guest=request.user,
                property_id=data["property_id"],
                check_in_date=data["check_in_date"],
                check_out_date=data["check_out_date"],
                guest_count=data["guest_count"],
                cancellation_policy_accepted=data["cancellation_policy_accepted"],
            )
        except BookingServiceError as exc:
            return _service_error_response(exc)

        return Response(
            {
                "message": "Booking hold created. Complete checkout before the timer expires.",
                "booking": BookingHoldSerializer(booking).data,
            },
            status=status.HTTP_201_CREATED,
        )


class CancelBookingHoldView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id: int):
        from apps.payments.services.refund_service import (
            cancel_booking_with_refund_policy,
        )

        try:
            booking, refund = cancel_booking_with_refund_policy(
                booking_id=booking_id,
                user=request.user,
            )
        except BookingServiceError as exc:
            return _service_error_response(exc)

        payload = {
            "message": "Booking cancelled.",
            "booking": BookingHoldSerializer(booking).data,
        }
        if refund is not None:
            payload["refund"] = {
                "id": refund.id,
                "status": refund.status,
                "amount_paise": int(refund.amount_paise),
                "reason": refund.reason,
            }
        return Response(
            payload,
            status=status.HTTP_200_OK,
        )


class BookingHoldDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, booking_id: int):
        try:
            booking = get_booking_for_user(
                booking_id=booking_id,
                user=request.user,
            )
        except BookingServiceError as exc:
            return _service_error_response(exc)

        return Response(
            {
                "booking": BookingHoldSerializer(booking).data,
            },
            status=status.HTTP_200_OK,
        )
