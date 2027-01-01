from django.urls import path

from .views import OwnerRazorpayOnboardView, OwnerRazorpayStatusView

urlpatterns = [
    path("onboard/", OwnerRazorpayOnboardView.as_view(), name="owner-razorpay-onboard"),
    path("status/", OwnerRazorpayStatusView.as_view(), name="owner-razorpay-status"),
]
