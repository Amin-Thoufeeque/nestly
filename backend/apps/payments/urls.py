from django.urls import path

from .views import (
    BookingPaymentStatusView,
    OwnerRazorpayOnboardView,
    OwnerRazorpayStatusView,
    PaymentOrderCreateView,
    PaymentVerifyView,
    RazorpayWebhookView,
)

urlpatterns = [
    path("orders/", PaymentOrderCreateView.as_view(), name="payment-order-create"),
    path("verify/", PaymentVerifyView.as_view(), name="payment-verify"),
    path(
        "bookings/<int:booking_id>/",
        BookingPaymentStatusView.as_view(),
        name="booking-payment-status",
    ),
    path(
        "webhooks/razorpay/",
        RazorpayWebhookView.as_view(),
        name="razorpay-webhook",
    ),
    path(
        "owner/razorpay/onboard/",
        OwnerRazorpayOnboardView.as_view(),
        name="payments-owner-razorpay-onboard",
    ),
    path(
        "owner/razorpay/status/",
        OwnerRazorpayStatusView.as_view(),
        name="payments-owner-razorpay-status",
    ),
]
