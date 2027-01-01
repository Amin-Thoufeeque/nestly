from rest_framework import serializers

from apps.bookings.models import Booking


class BookingHoldCreateSerializer(serializers.Serializer):
    property_id = serializers.IntegerField(min_value=1)
    check_in_date = serializers.DateField()
    check_out_date = serializers.DateField()
    guest_count = serializers.IntegerField(min_value=1)
    cancellation_policy_accepted = serializers.BooleanField(
        required=False,
        default=False,
    )


class BookingHoldSerializer(serializers.ModelSerializer):
    property_id = serializers.IntegerField(read_only=True)
    property_title = serializers.CharField(
        source="property_title_snapshot",
        read_only=True,
    )

    class Meta:
        model = Booking
        fields = [
            "id",
            "property_id",
            "property_title",
            "status",
            "check_in_date",
            "check_out_date",
            "nights",
            "guest_count",
            "nightly_price_paise",
            "total_amount_paise",
            "hold_expires_at",
            "confirmed_at",
            "cancelled_at",
            "expired_at",
            "refund_eligible",
            "created_at",
        ]
        read_only_fields = fields
