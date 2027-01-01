
from django.conf import settings
from django.db import models
from django.db.models import Q, F
from django.utils import timezone


# ==================================================
# ENUMS
# ==================================================


class PaymentOrderStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    CREATED = "CREATED", "Created"
    ATTEMPTED = "ATTEMPTED", "Attempted"
    PAID = "PAID", "Paid"
    FAILED = "FAILED", "Failed"


class PaymentStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    AUTHORIZED = "AUTHORIZED", "Authorized"
    CAPTURED = "CAPTURED", "Captured"
    FAILED = "FAILED", "Failed"
    REFUNDED = "REFUNDED", "Refunded"


class PaymentVerificationStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    VERIFIED = "VERIFIED", "Verified"
    FAILED = "FAILED", "Failed"


class RefundReason(models.TextChoices):
    GUEST_CANCELLATION = (
        "GUEST_CANCELLATION",
        "Guest Cancellation",
    )
    LATE_PAYMENT = "LATE_PAYMENT", "Late Payment"
    DUPLICATE_PAYMENT = "DUPLICATE_PAYMENT", "Duplicate Payment"
    BOOKING_UNFULFILLABLE = (
        "BOOKING_UNFULFILLABLE",
        "Booking Unfulfillable",
    )


class RefundStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    PROCESSING = "PROCESSING", "Processing"
    PROCESSED = "PROCESSED", "Processed"
    FAILED = "FAILED", "Failed"


class CommissionStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    EARNED = "EARNED", "Earned"
    VOIDED = "VOIDED", "Voided"


class LinkedAccountStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    UNDER_REVIEW = "UNDER_REVIEW", "Under Review"
    ACTIVE = "ACTIVE", "Active"
    REJECTED = "REJECTED", "Rejected"
    SUSPENDED = "SUSPENDED", "Suspended"


class TransferStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    PROCESSING = "PROCESSING", "Processing"
    PROCESSED = "PROCESSED", "Processed"
    FAILED = "FAILED", "Failed"
    CANCELLED = "CANCELLED", "Cancelled"
    REVERSED = "REVERSED", "Reversed"


class SettlementStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    ON_HOLD = "ON_HOLD", "On Hold"
    SETTLED = "SETTLED", "Settled"
    FAILED = "FAILED", "Failed"


class TransferReversalStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    PROCESSING = "PROCESSING", "Processing"
    PROCESSED = "PROCESSED", "Processed"
    FAILED = "FAILED", "Failed"


# ==================================================
# 1. PAYMENT ORDER
# ==================================================


class PaymentOrder(models.Model):
    booking = models.ForeignKey(
        "bookings.Booking",
        on_delete=models.PROTECT,
        related_name="payment_orders",
    )

    razorpay_order_id = models.CharField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
    )

    receipt = models.CharField(
        max_length=40,
        unique=True,
    )

    amount_paise = models.PositiveBigIntegerField()

    status = models.CharField(
        max_length=20,
        choices=PaymentOrderStatus.choices,
        default=PaymentOrderStatus.PENDING,
    )

    idempotency_key = models.CharField(
        max_length=100,
        unique=True,
    )

    attempt_count = models.PositiveIntegerField(
        default=0,
    )

    last_attempt_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    failure_reason = models.CharField(
        max_length=500,
        blank=True,
        default="",
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        db_table = "payment_orders"

        ordering = ["-created_at"]

        indexes = [
            models.Index(fields=["booking", "status"]),
            models.Index(fields=["status", "updated_at"]),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount_paise__gt=0),
                name="payment_order_positive_amount",
            ),
        ]

    def __str__(self):
        return f"Order {self.id} - {self.status}"


# ==================================================
# 2. PAYMENT
# ==================================================


class Payment(models.Model):
    order = models.ForeignKey(
        PaymentOrder,
        on_delete=models.PROTECT,
        related_name="payments",
    )

    razorpay_payment_id = models.CharField(
        max_length=64,
        unique=True,
    )

    razorpay_signature = models.CharField(
        max_length=255,
        blank=True,
        default="",
    )

    amount_paise = models.PositiveBigIntegerField()

    gateway_fee_paise = models.PositiveBigIntegerField(
        default=0,
    )

    gateway_tax_paise = models.PositiveBigIntegerField(
        default=0,
    )

    method = models.CharField(
        max_length=50,
        blank=True,
        default="",
    )

    status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
    )

    verification_status = models.CharField(
        max_length=20,
        choices=PaymentVerificationStatus.choices,
        default=PaymentVerificationStatus.PENDING,
    )

    verified_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    authorized_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    captured_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    failure_reason = models.CharField(
        max_length=500,
        blank=True,
        default="",
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        db_table = "payments"

        ordering = ["-created_at"]

        indexes = [
            models.Index(fields=["order", "status"]),
            models.Index(fields=["status", "updated_at"]),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount_paise__gt=0),
                name="payment_positive_amount",
            ),
        ]

    @property
    def booking(self):
        return self.order.booking

    @property
    def is_verified_and_captured(self):
        return (
            self.status == PaymentStatus.CAPTURED
            and self.verification_status
            == PaymentVerificationStatus.VERIFIED
        )

    def __str__(self):
        return f"{self.razorpay_payment_id} - {self.status}"


# ==================================================
# 3. REFUND
# ==================================================


class Refund(models.Model):
    payment = models.OneToOneField(
        Payment,
        on_delete=models.PROTECT,
        related_name="refund",
    )

    razorpay_refund_id = models.CharField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
    )

    amount_paise = models.PositiveBigIntegerField()

    reason = models.CharField(
        max_length=30,
        choices=RefundReason.choices,
    )

    status = models.CharField(
        max_length=20,
        choices=RefundStatus.choices,
        default=RefundStatus.PENDING,
    )

    idempotency_key = models.CharField(
        max_length=100,
        unique=True,
    )

    attempt_count = models.PositiveIntegerField(
        default=0,
    )

    last_attempt_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    next_retry_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    failure_reason = models.CharField(
        max_length=500,
        blank=True,
        default="",
    )

    requested_at = models.DateTimeField(
        default=timezone.now,
    )

    processed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        db_table = "refunds"

        ordering = ["-created_at"]

        indexes = [
            models.Index(fields=["status", "next_retry_at"]),
            models.Index(fields=["status", "updated_at"]),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount_paise__gt=0),
                name="refund_positive_amount",
            ),
        ]

    @property
    def booking(self):
        return self.payment.order.booking

    def __str__(self):
        return f"Refund {self.id} - {self.status}"


# ==================================================
# 4. RAZORPAY WEBHOOK EVENT
# ==================================================


class RazorpayWebhookEvent(models.Model):
    event_id = models.CharField(
        max_length=100,
        unique=True,
    )

    event_type = models.CharField(
        max_length=100,
    )

    payload = models.JSONField()

    signature_valid = models.BooleanField()

    processed = models.BooleanField(
        default=False,
    )

    processed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    processing_attempts = models.PositiveIntegerField(
        default=0,
    )

    last_attempt_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    last_error = models.TextField(
        blank=True,
        default="",
    )

    next_retry_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    received_at = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        db_table = "razorpay_webhook_events"

        ordering = ["-received_at"]

        indexes = [
            models.Index(
                fields=[
                    "processed",
                    "next_retry_at",
                    "received_at",
                ],
            ),
            models.Index(
                fields=["event_type", "received_at"],
            ),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(signature_valid=True),
                name="webhook_valid_signature_only",
            ),
            models.CheckConstraint(
                condition=(
                    Q(processed=False, processed_at__isnull=True)
                    | Q(processed=True, processed_at__isnull=False)
                ),
                name="webhook_processed_timestamp",
            ),
        ]

    def __str__(self):
        return f"{self.event_type} - {self.event_id}"


# ==================================================
# 5. COMMISSION RECORD
# ==================================================


class CommissionRecord(models.Model):
    booking = models.OneToOneField(
        "bookings.Booking",
        on_delete=models.PROTECT,
        related_name="commission_record",
    )

    payment = models.OneToOneField(
        Payment,
        on_delete=models.PROTECT,
        related_name="commission_record",
    )

    gross_amount_paise = models.PositiveBigIntegerField()

    rate_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
    )

    commission_amount_paise = models.PositiveBigIntegerField()

    owner_share_paise = models.PositiveBigIntegerField()

    status = models.CharField(
        max_length=20,
        choices=CommissionStatus.choices,
        default=CommissionStatus.PENDING,
    )

    calculated_at = models.DateTimeField(
        auto_now_add=True,
    )

    earned_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    voided_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    class Meta:
        db_table = "commission_records"

        ordering = ["-calculated_at"]

        indexes = [
            models.Index(fields=["status", "calculated_at"]),
            models.Index(fields=["status", "earned_at"]),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(gross_amount_paise__gt=0),
                name="commission_positive_gross",
            ),
            models.CheckConstraint(
                condition=(
                    Q(rate_percent__gte=0)
                    & Q(rate_percent__lte=100)
                ),
                name="commission_valid_rate",
            ),
            models.CheckConstraint(
                condition=Q(
                    gross_amount_paise=(
                        F("commission_amount_paise")
                        + F("owner_share_paise")
                    )
                ),
                name="commission_amount_balance",
            ),
            models.CheckConstraint(
                condition=(
                    Q(status=CommissionStatus.VOIDED,
                      voided_at__isnull=False)
                    | (
                        ~Q(status=CommissionStatus.VOIDED)
                        & Q(voided_at__isnull=True)
                    )
                ),
                name="commission_voided_timestamp",
            ),
            models.CheckConstraint(
                condition=(
                    ~Q(status=CommissionStatus.EARNED)
                    | Q(earned_at__isnull=False)
                ),
                name="commission_earned_timestamp",
            ),
        ]

    def __str__(self):
        return (
            f"Commission for booking {self.booking_id}"
            f" - {self.status}"
        )


# ==================================================
# 6. OWNER LINKED ACCOUNT
# ==================================================


class OwnerLinkedAccount(models.Model):
    owner = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="razorpay_linked_account",
    )

    razorpay_account_id = models.CharField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
    )

    razorpay_stakeholder_id = models.CharField(
        max_length=64,
        blank=True,
        default="",
    )

    razorpay_product_id = models.CharField(
        max_length=64,
        blank=True,
        default="",
    )

    status = models.CharField(
        max_length=20,
        choices=LinkedAccountStatus.choices,
        default=LinkedAccountStatus.PENDING,
    )

    provider_status = models.CharField(
        max_length=100,
        blank=True,
        default="",
    )

    transfers_enabled = models.BooleanField(
        default=False,
    )

    idempotency_key = models.CharField(
        max_length=100,
        unique=True,
    )

    failure_reason = models.CharField(
        max_length=500,
        blank=True,
        default="",
    )

    onboarded_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    last_synced_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        db_table = "owner_linked_accounts"

        indexes = [
            models.Index(
                fields=["status", "transfers_enabled"],
            ),
        ]

        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(transfers_enabled=False)
                    | (
                        Q(status=LinkedAccountStatus.ACTIVE)
                        & Q(razorpay_account_id__isnull=False)
                        & ~Q(razorpay_account_id="")
                    )
                ),
                name="linked_account_transfer_eligibility",
            ),
        ]

    @property
    def can_receive_transfers(self):
        return (
            self.status == LinkedAccountStatus.ACTIVE
            and self.transfers_enabled
            and bool(self.razorpay_account_id)
        )

    def __str__(self):
        return f"Linked Account - Owner {self.owner_id}"


# ==================================================
# 7. OWNER TRANSFER
# ==================================================


class OwnerTransfer(models.Model):
    commission_record = models.OneToOneField(
        CommissionRecord,
        on_delete=models.PROTECT,
        related_name="owner_transfer",
    )

    linked_account = models.ForeignKey(
        OwnerLinkedAccount,
        on_delete=models.PROTECT,
        related_name="transfers",
    )

    razorpay_account_id = models.CharField(
        max_length=64,
    )

    razorpay_transfer_id = models.CharField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
    )

    razorpay_settlement_id = models.CharField(
        max_length=64,
        null=True,
        blank=True,
    )

    amount_paise = models.PositiveBigIntegerField()

    status = models.CharField(
        max_length=20,
        choices=TransferStatus.choices,
        default=TransferStatus.PENDING,
    )

    settlement_status = models.CharField(
        max_length=20,
        choices=SettlementStatus.choices,
        default=SettlementStatus.PENDING,
    )

    idempotency_key = models.CharField(
        max_length=100,
        unique=True,
    )

    eligible_at = models.DateTimeField()

    attempt_count = models.PositiveIntegerField(
        default=0,
    )

    last_attempt_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    next_retry_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    failure_reason = models.CharField(
        max_length=500,
        blank=True,
        default="",
    )

    transferred_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    settled_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    cancelled_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    reversed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        db_table = "owner_transfers"

        ordering = ["-created_at"]

        indexes = [
            models.Index(fields=["status", "eligible_at"]),
            models.Index(fields=["status", "next_retry_at"]),
            models.Index(fields=["linked_account", "status"]),
            models.Index(
                fields=["settlement_status", "updated_at"],
            ),
            models.Index(fields=["razorpay_settlement_id"]),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount_paise__gt=0),
                name="owner_transfer_positive_amount",
            ),
            models.CheckConstraint(
                condition=(
                    ~Q(settlement_status=SettlementStatus.SETTLED)
                    | Q(settled_at__isnull=False)
                ),
                name="owner_transfer_settled_timestamp",
            ),
            models.CheckConstraint(
                condition=(
                    ~Q(status=TransferStatus.PROCESSED)
                    | Q(
                        razorpay_transfer_id__isnull=False,
                        transferred_at__isnull=False,
                    )
                ),
                name="owner_transfer_processed_details",
            ),
        ]

    @property
    def booking(self):
        return self.commission_record.booking

    @property
    def owner(self):
        return self.linked_account.owner

    def __str__(self):
        return f"Transfer {self.id} - {self.status}"


# ==================================================
# 8. TRANSFER REVERSAL
# ==================================================


class TransferReversal(models.Model):
    transfer = models.OneToOneField(
        OwnerTransfer,
        on_delete=models.PROTECT,
        related_name="reversal",
    )

    refund = models.ForeignKey(
        Refund,
        on_delete=models.PROTECT,
        related_name="transfer_reversals",
    )

    razorpay_reversal_id = models.CharField(
        max_length=64,
        unique=True,
        null=True,
        blank=True,
    )

    amount_paise = models.PositiveBigIntegerField()

    status = models.CharField(
        max_length=20,
        choices=TransferReversalStatus.choices,
        default=TransferReversalStatus.PENDING,
    )

    idempotency_key = models.CharField(
        max_length=100,
        unique=True,
    )

    attempt_count = models.PositiveIntegerField(
        default=0,
    )

    last_attempt_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    next_retry_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    failure_reason = models.CharField(
        max_length=500,
        blank=True,
        default="",
    )

    processed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(
        auto_now_add=True,
    )

    updated_at = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        db_table = "transfer_reversals"

        ordering = ["-created_at"]

        indexes = [
            models.Index(fields=["status", "next_retry_at"]),
            models.Index(fields=["status", "updated_at"]),
        ]

        constraints = [
            models.CheckConstraint(
                condition=Q(amount_paise__gt=0),
                name="transfer_reversal_positive_amount",
            ),
        ]

    def __str__(self):
        return f"Reversal {self.id} - {self.status}"
