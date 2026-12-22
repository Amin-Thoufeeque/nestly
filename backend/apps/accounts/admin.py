from django.contrib import admin

from .models import EmailOTP, OwnerProfile, User


@admin.register(User)
class UserAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "email",
        "name",
        "phone",
        "role",
        "is_active",
        "is_super_admin",
        "email_verified_at",
        "blocked_at",
        "created_at",
    )
    list_filter = ("role", "is_active", "is_super_admin")
    search_fields = ("email", "name", "phone")
    ordering = ("-created_at",)
    readonly_fields = ("created_at", "updated_at")


@admin.register(EmailOTP)
class EmailOTPAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "purpose",
        "attempts",
        "expires_at",
        "used_at",
        "invalidated_at",
        "created_at",
    )
    list_filter = ("purpose",)
    search_fields = ("user__email", "user__name")
    ordering = ("-created_at",)
    readonly_fields = ("created_at",)


@admin.register(OwnerProfile)
class OwnerProfileAdmin(admin.ModelAdmin):
    list_display = ("id", "user", "created_at", "updated_at")
    search_fields = ("user__email", "user__name")
    ordering = ("-created_at",)
    readonly_fields = ("created_at", "updated_at")
