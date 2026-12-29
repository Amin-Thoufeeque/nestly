from django.db import models

# Create your models here.

import uuid

from django.conf import settings
from django.db import models
from django.db.models import F, Q


class BookingStatus(models.TextChoices):
    HOLD = "HOLD", "Hold"
    CONFIRMED = "CONFIRMED", "Confirmed"
    COMPLETED = "COMPLETED", "Completed"
    EXPIRED = "EXPIRED", "Expired"
    PAYMENT_FAILED = "PAYMENT_FAILED", "Payment Failed"
    CANCELLED = "CANCELLED", "Cancelled"


class Booking(models.Model):

    # Relationships
    guest = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="guest_bookings",
    )

    property = models.ForeignKey(
        "properties.Property",
        on_delete=models.PROTECT,
        related_name="bookings",
    )

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="owned_bookings",
    )

    # Booking status
    status = models.CharField(
        max_length=20,
        choices=BookingStatus.choices,
        default=BookingStatus.HOLD,
    )

    # Booking dates
    check_in_date = models.DateField()
    check_out_date = models.DateField()

    nights = models.PositiveSmallIntegerField()
    guest_count = models.PositiveSmallIntegerField()

    # Price snapshots (stored in paise)
    nightly_price_paise = models.PositiveIntegerField()
    total_amount_paise = models.PositiveIntegerField()

    # Property snapshot
    property_title_snapshot = models.CharField(max_length=200)

    # Cancellation policy
    cancellation_policy_accepted_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    # Temporary hold management
    hold_token = models.UUIDField(
        default=uuid.uuid4,
        unique=True,
        editable=False,
    )

    hold_expires_at = models.DateTimeField()

    # Booking lifecycle timestamps
    confirmed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    completed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    cancelled_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    expired_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    # Refund eligibility
    refund_eligible = models.BooleanField(
        null=True,
        blank=True,
    )

    # System timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "bookings"

        ordering = ["-created_at"]

        indexes = [
            models.Index(
                fields=["property", "check_in_date", "check_out_date"],
                name="booking_property_dates_idx",
            ),
            models.Index(
                fields=["guest", "status"],
                name="booking_guest_status_idx",
            ),
            models.Index(
                fields=["owner", "status"],
                name="booking_owner_status_idx",
            ),
            models.Index(
                fields=["status", "hold_expires_at"],
                name="booking_hold_expiry_idx",
            ),
            models.Index(
                fields=["status", "check_out_date"],
                name="booking_checkout_idx",
            ),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(check_out_date__gt=F("check_in_date")),
                name="booking_checkout_after_checkin",
            ),
            models.CheckConstraint(
                condition=Q(nights__gt=0),
                name="booking_nights_positive",
            ),
            models.CheckConstraint(
                condition=Q(guest_count__gt=0),
                name="booking_guest_count_positive",
            ),
            models.CheckConstraint(
                condition=Q(total_amount_paise__gt=0),
                name="booking_amount_positive",
            ),
        ]

    def __str__(self):
        return f"Booking #{self.id} - {self.status}"


class CheckoutLockout(models.Model):

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="checkout_lockout",
    )

    consecutive_failures = models.PositiveSmallIntegerField(default=0)

    locked_until = models.DateTimeField(
        null=True,
        blank=True,
    )

    last_reset_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "checkout_lockouts"

        constraints = [
            models.CheckConstraint(
                condition=Q(consecutive_failures__gte=0),
                name="checkout_failures_non_negative",
            ),
        ]

    def __str__(self):
        return f"Checkout lockout - User {self.user_id}"
