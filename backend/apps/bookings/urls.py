from django.urls import path

from .views import (
    BookingHoldDetailView,
    CancelBookingHoldView,
    CreateBookingHoldView,
)

urlpatterns = [
    path("holds/", CreateBookingHoldView.as_view(), name="booking-hold-create"),
    path(
        "<int:booking_id>/",
        BookingHoldDetailView.as_view(),
        name="booking-hold-detail",
    ),
    path(
        "<int:booking_id>/cancel/",
        CancelBookingHoldView.as_view(),
        name="booking-hold-cancel",
    ),
]
