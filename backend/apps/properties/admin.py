from django.contrib import admin

from .models import (
    Amenity,
    AvailabilityBlock,
    City,
    District,
    Property,
    PropertyAmenity,
    PropertyApproval,
    PropertyApprovalHistory,
    PropertyBlock,
    PropertyBlockHistory,
    PropertyPhoto,
    State,
    WishlistItem,
)


@admin.register(State)
class StateAdmin(admin.ModelAdmin):
    list_display = ("id", "name")
    search_fields = ("name",)


@admin.register(District)
class DistrictAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "state")
    list_filter = ("state",)
    search_fields = ("name", "state__name")


@admin.register(City)
class CityAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "district", "is_popular_region")
    list_filter = ("is_popular_region",)
    search_fields = ("name", "district__name")


@admin.register(Amenity)
class AmenityAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "is_active", "created_at")
    list_filter = ("is_active",)
    search_fields = ("name",)


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "owner", "city", "locality", "pin_code")
    list_filter = ("city",)
    search_fields = ("title", "locality", "owner__email", "pin_code")


admin.site.register(PropertyApproval)
admin.site.register(PropertyApprovalHistory)
admin.site.register(PropertyBlock)
admin.site.register(PropertyBlockHistory)
admin.site.register(PropertyAmenity)
admin.site.register(PropertyPhoto)
admin.site.register(AvailabilityBlock)
admin.site.register(WishlistItem)
