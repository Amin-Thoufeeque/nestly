from django.contrib import admin

from .models import (
    CommissionRecord,
    OwnerLinkedAccount,
    OwnerTransfer,
    Payment,
    PaymentOrder,
    RazorpayWebhookEvent,
    Refund,
    TransferReversal,
)


@admin.register(PaymentOrder)
class PaymentOrderAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "booking",
        "razorpay_order_id",
        "receipt",
        "amount_paise",
        "status",
        "attempt_count",
        "created_at",
    )
    list_filter = ("status",)
    search_fields = ("razorpay_order_id", "receipt", "booking__id")
    readonly_fields = ("idempotency_key", "created_at", "updated_at")


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "razorpay_payment_id",
        "order",
        "amount_paise",
        "status",
        "verification_status",
        "method",
        "captured_at",
    )
    list_filter = ("status", "verification_status", "method")
    search_fields = ("razorpay_payment_id", "order__razorpay_order_id")
    exclude = ("razorpay_signature",)
    readonly_fields = ("created_at", "updated_at", "verified_at", "captured_at")


@admin.register(Refund)
class RefundAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "payment",
        "razorpay_refund_id",
        "amount_paise",
        "reason",
        "status",
        "attempt_count",
        "processed_at",
    )
    list_filter = ("status", "reason")
    search_fields = ("razorpay_refund_id", "payment__razorpay_payment_id")
    readonly_fields = ("idempotency_key", "created_at", "updated_at")


@admin.register(RazorpayWebhookEvent)
class RazorpayWebhookEventAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "event_id",
        "event_type",
        "processed",
        "processing_attempts",
        "received_at",
        "processed_at",
    )
    list_filter = ("processed", "event_type")
    search_fields = ("event_id", "event_type")
    readonly_fields = ("received_at", "processed_at")


@admin.register(CommissionRecord)
class CommissionRecordAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "booking",
        "payment",
        "gross_amount_paise",
        "rate_percent",
        "commission_amount_paise",
        "owner_share_paise",
        "status",
        "calculated_at",
    )
    list_filter = ("status", "rate_percent")
    readonly_fields = (
        "gross_amount_paise",
        "rate_percent",
        "commission_amount_paise",
        "owner_share_paise",
        "calculated_at",
        "earned_at",
        "voided_at",
    )


@admin.register(OwnerLinkedAccount)
class OwnerLinkedAccountAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "owner",
        "razorpay_account_id",
        "status",
        "transfers_enabled",
        "onboarded_at",
        "last_synced_at",
    )
    list_filter = ("status", "transfers_enabled")
    search_fields = ("owner__email", "razorpay_account_id")
    readonly_fields = ("idempotency_key", "created_at", "updated_at")


@admin.register(OwnerTransfer)
class OwnerTransferAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "commission_record",
        "razorpay_account_id",
        "razorpay_transfer_id",
        "amount_paise",
        "status",
        "settlement_status",
        "eligible_at",
    )
    list_filter = ("status", "settlement_status")
    search_fields = ("razorpay_transfer_id", "razorpay_account_id")
    readonly_fields = ("idempotency_key", "created_at", "updated_at")


@admin.register(TransferReversal)
class TransferReversalAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "transfer",
        "refund",
        "razorpay_reversal_id",
        "amount_paise",
        "status",
        "attempt_count",
        "processed_at",
    )
    list_filter = ("status",)
    search_fields = ("razorpay_reversal_id",)
    readonly_fields = ("idempotency_key", "created_at", "updated_at")
