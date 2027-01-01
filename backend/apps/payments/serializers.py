from rest_framework import serializers

from .services.linked_account_service import SUPPORTED_BUSINESS_TYPES


class PaymentOrderCreateSerializer(serializers.Serializer):
    booking_id = serializers.IntegerField(min_value=1)
    cancellation_policy_accepted = serializers.BooleanField(
        required=False,
        allow_null=True,
        default=None,
    )

    def validate(self, attrs):
        # Strictly reject any attempt to supply payment amount from the client.
        raw = getattr(self, "initial_data", {}) or {}
        if isinstance(raw, dict) and (
            "amount" in raw or "amount_paise" in raw or "total_amount_paise" in raw
        ):
            raise serializers.ValidationError(
                {"amount": "Payment amount cannot be supplied by the client."}
            )
        return attrs


class PaymentVerifySerializer(serializers.Serializer):
    booking_id = serializers.IntegerField(min_value=1)
    razorpay_order_id = serializers.CharField(max_length=64, trim_whitespace=True)
    razorpay_payment_id = serializers.CharField(max_length=64, trim_whitespace=True)
    razorpay_signature = serializers.CharField(max_length=255, trim_whitespace=True)


class OwnerRazorpayOnboardSerializer(serializers.Serializer):
    legal_business_name = serializers.CharField(
        max_length=200,
        required=False,
        allow_blank=True,
    )
    contact_name = serializers.CharField(
        max_length=150,
        required=False,
        allow_blank=True,
    )
    phone = serializers.RegexField(
        regex=r"^[6-9][0-9]{9}$",
        required=False,
        error_messages={"invalid": "Enter a valid 10-digit Indian mobile number."},
    )
    business_type = serializers.ChoiceField(
        choices=sorted(SUPPORTED_BUSINESS_TYPES),
        required=False,
        default="individual",
    )
    pan = serializers.RegexField(
        regex=r"^[A-Za-z]{5}[0-9]{4}[A-Za-z]$",
        error_messages={"invalid": "Enter a valid 10-character PAN (e.g. ABCDE1234F)."},
    )
    gst = serializers.CharField(
        max_length=15,
        required=False,
        allow_blank=True,
        default="",
    )
    street1 = serializers.CharField(max_length=255)
    street2 = serializers.CharField(
        max_length=255,
        required=False,
        allow_blank=True,
        default="",
    )
    city = serializers.CharField(max_length=100)
    state = serializers.CharField(max_length=100)
    postal_code = serializers.RegexField(
        regex=r"^[1-9][0-9]{5}$",
        error_messages={"invalid": "Enter a valid 6-digit Indian PIN code."},
    )
