from django.contrib import admin

from .models import Booking, CheckoutLockout


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "property",
        "guest",
        "status",
        "check_in_date",
        "check_out_date",
        "nights",
        "total_amount_paise",
        "hold_expires_at",
    )
    list_filter = ("status", "check_in_date")
    search_fields = ("guest__email", "property__title", "hold_token")
    readonly_fields = ("hold_token", "created_at", "updated_at")


@admin.register(CheckoutLockout)
class CheckoutLockoutAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "consecutive_failures",
        "locked_until",
        "last_reset_at",
        "updated_at",
    )
    search_fields = ("user__email",)
