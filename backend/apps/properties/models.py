
from django.conf import settings
from django.core.validators import (
    MaxValueValidator,
    MinValueValidator,
    RegexValidator,
)
from django.db import models
from django.db.models import Q


# ---------------------------------------------------------------------
# A. ENUMS / CHOICES
# ---------------------------------------------------------------------


class PropertyOperationalStatus(models.TextChoices):
    ACTIVE = "ACTIVE", "Active"
    INACTIVE = "INACTIVE", "Inactive"


class DeactivatorRole(models.TextChoices):
    OWNER = "OWNER", "Owner"
    ADMIN = "ADMIN", "Admin"


class PropertyApprovalStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    APPROVED = "APPROVED", "Approved"
    REJECTED = "REJECTED", "Rejected"


class PropertyApprovalAction(models.TextChoices):
    APPROVED = "APPROVED", "Approved"
    REJECTED = "REJECTED", "Rejected"


class PropertyBlockAction(models.TextChoices):
    BLOCKED = "BLOCKED", "Blocked"
    UNBLOCKED = "UNBLOCKED", "Unblocked"


# ---------------------------------------------------------------------
# B. LOCATION
# ---------------------------------------------------------------------


class State(models.Model):
    name = models.CharField(max_length=100, unique=True)

    class Meta:
        db_table = "states"
        ordering = ["name"]

    def __str__(self):
        return self.name


class District(models.Model):
    state = models.ForeignKey(
        State,
        on_delete=models.PROTECT,
        related_name="districts",
    )

    name = models.CharField(max_length=100)

    class Meta:
        db_table = "districts"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                fields=["state", "name"],
                name="unique_district_per_state",
            ),
        ]

    def __str__(self):
        return f"{self.name}, {self.state.name}"


class City(models.Model):
    district = models.ForeignKey(
        District,
        on_delete=models.PROTECT,
        related_name="cities",
        null=True,
        blank=True,
    )

    name = models.CharField(max_length=100)

    is_popular_region = models.BooleanField(default=False)

    class Meta:
        db_table = "cities"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["name"], name="city_name_idx"),
        ]

    def __str__(self):
        if self.district:
            return f"{self.name}, {self.district.name}"

        return self.name


# ---------------------------------------------------------------------
# C. AMENITIES
# ---------------------------------------------------------------------


class Amenity(models.Model):
    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(blank=True, default="")

    is_active = models.BooleanField(default=True)

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_amenities",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "amenities"
        ordering = ["name"]

    def __str__(self):
        return self.name


# ---------------------------------------------------------------------
# D. PROPERTIES
# ---------------------------------------------------------------------


class Property(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="properties",
    )

    title = models.CharField(max_length=200)
    description = models.TextField()

    city = models.ForeignKey(
        City,
        on_delete=models.PROTECT,
        related_name="properties",
    )

    locality = models.CharField(max_length=150)
    full_address = models.CharField(max_length=500)

    pin_code = models.CharField(
        max_length=6,
        validators=[
            RegexValidator(
                regex=r"^[1-9][0-9]{5}$",
                message="Enter a valid 6-digit Indian PIN code.",
            )
        ],
    )

    latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[
            MinValueValidator(-90),
            MaxValueValidator(90),
        ],
    )

    longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        validators=[
            MinValueValidator(-180),
            MaxValueValidator(180),
        ],
    )

    price_per_night_paise = models.PositiveIntegerField()

    max_guests = models.PositiveSmallIntegerField()
    bedrooms = models.PositiveSmallIntegerField()
    beds = models.PositiveSmallIntegerField()
    bathrooms = models.PositiveSmallIntegerField()

    operational_status = models.CharField(
        max_length=10,
        choices=PropertyOperationalStatus.choices,
        default=PropertyOperationalStatus.ACTIVE,
    )

    features = models.JSONField(default=dict, blank=True)

    house_rules = models.JSONField(default=list, blank=True)

    deactivated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="deactivated_properties",
    )

    deactivated_by_role = models.CharField(
        max_length=5,
        choices=DeactivatorRole.choices,
        null=True,
        blank=True,
    )

    deactivated_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    avg_rating = models.DecimalField(
        max_digits=3,
        decimal_places=2,
        null=True,
        blank=True,
    )

    review_count = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "properties"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["owner", "operational_status"],
                name="prop_owner_status_idx",
            ),
            models.Index(
                fields=["city", "operational_status"],
                name="prop_city_status_idx",
            ),
            models.Index(
                fields=["operational_status"],
                name="prop_status_idx",
            ),
            models.Index(
                fields=["price_per_night_paise"],
                name="prop_price_idx",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=Q(latitude__gte=-90) & Q(latitude__lte=90),
                name="property_latitude_range",
            ),
            models.CheckConstraint(
                condition=Q(longitude__gte=-180)
                & Q(longitude__lte=180),
                name="property_longitude_range",
            ),
            models.CheckConstraint(
                condition=Q(avg_rating__isnull=True)
                | (Q(avg_rating__gte=0) & Q(avg_rating__lte=5)),
                name="property_rating_range",
            ),
        ]

    def __str__(self):
        return self.title


# ---------------------------------------------------------------------
# E. PROPERTY APPROVAL
# ---------------------------------------------------------------------


class PropertyApproval(models.Model):
    property = models.OneToOneField(
        Property,
        on_delete=models.CASCADE,
        related_name="approval",
    )

    status = models.CharField(
        max_length=10,
        choices=PropertyApprovalStatus.choices,
        default=PropertyApprovalStatus.PENDING,
    )

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="property_approval_reviews",
    )

    reviewed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    rejection_reason = models.TextField(
        null=True,
        blank=True,
    )

    published_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "property_approvals"

    def __str__(self):
        return f"{self.property.title} - {self.status}"


class PropertyApprovalHistory(models.Model):
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="approval_history",
    )

    admin = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="property_approval_actions",
    )

    action = models.CharField(
        max_length=10,
        choices=PropertyApprovalAction.choices,
    )

    reason = models.TextField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "property_approval_history"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["property", "created_at"],
                name="prop_approval_hist_idx",
            ),
            models.Index(
                fields=["admin", "created_at"],
                name="admin_approval_hist_idx",
            ),
            models.Index(
                fields=["action"],
                name="approval_action_idx",
            ),
        ]

    def __str__(self):
        return f"{self.property.title} - {self.action}"


# ---------------------------------------------------------------------
# F. PROPERTY BLOCKING
# ---------------------------------------------------------------------


class PropertyBlock(models.Model):
    property = models.OneToOneField(
        Property,
        on_delete=models.CASCADE,
        related_name="block",
    )

    blocked_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="blocked_properties",
    )

    reason = models.TextField()

    blocked_at = models.DateTimeField(auto_now_add=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "property_blocks"

    def __str__(self):
        return f"Blocked - {self.property.title}"


class PropertyBlockHistory(models.Model):
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="block_history",
    )

    admin = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="property_block_actions",
    )

    action = models.CharField(
        max_length=10,
        choices=PropertyBlockAction.choices,
    )

    reason = models.TextField(
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "property_block_history"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["property", "created_at"],
                name="prop_block_hist_idx",
            ),
            models.Index(
                fields=["admin", "created_at"],
                name="admin_block_hist_idx",
            ),
            models.Index(
                fields=["action"],
                name="block_action_idx",
            ),
        ]

    def __str__(self):
        return f"{self.property.title} - {self.action}"


# ---------------------------------------------------------------------
# G. PROPERTY AMENITIES
# ---------------------------------------------------------------------


class PropertyAmenity(models.Model):
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="property_amenities",
    )

    amenity = models.ForeignKey(
        Amenity,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="property_amenities",
    )

    custom_name = models.CharField(
        max_length=100,
        null=True,
        blank=True,
    )

    class Meta:
        db_table = "property_amenities"
        constraints = [
            models.CheckConstraint(
                condition=(
                    Q(amenity__isnull=False, custom_name__isnull=True)
                    | Q(amenity__isnull=True, custom_name__isnull=False)
                ),
                name="property_amenity_exactly_one_source",
            ),
            models.UniqueConstraint(
                fields=["property", "amenity"],
                name="unique_property_catalogue_amenity",
            ),
            models.UniqueConstraint(
                fields=["property", "custom_name"],
                condition=Q(custom_name__isnull=False),
                name="unique_property_custom_amenity",
            ),
        ]
        indexes = [
            models.Index(
                fields=["amenity"],
                name="prop_amenity_idx",
            ),
        ]

    def __str__(self):
        return (
            f"{self.property.title} - {self.amenity.name}"
            if self.amenity
            else f"{self.property.title} - {self.custom_name}"
        )


# ---------------------------------------------------------------------
# H. PROPERTY PHOTOS
# ---------------------------------------------------------------------


class PropertyPhoto(models.Model):
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="photos",
    )

    cloudinary_public_id = models.CharField(max_length=255)
    url = models.CharField(max_length=500)

    display_order = models.PositiveSmallIntegerField(default=0)
    is_cover = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "property_photos"
        ordering = ["display_order"]
        indexes = [
            models.Index(
                fields=["property", "display_order"],
                name="prop_photo_order_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["property"],
                condition=Q(is_cover=True),
                name="unique_property_cover_photo",
            ),
        ]

    def __str__(self):
        return f"Photo - {self.property.title}"


# ---------------------------------------------------------------------
# I. AVAILABILITY
# ---------------------------------------------------------------------


class AvailabilityBlock(models.Model):
    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="availability_blocks",
    )

    blocked_date = models.DateField()

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "availability_blocks"
        ordering = ["blocked_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["property", "blocked_date"],
                name="unique_property_blocked_date",
            ),
        ]

    def __str__(self):
        return f"{self.property.title} - {self.blocked_date}"


# ---------------------------------------------------------------------
# J. WISHLIST
# ---------------------------------------------------------------------


class WishlistItem(models.Model):
    guest = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="wishlist_items",
    )

    property = models.ForeignKey(
        Property,
        on_delete=models.CASCADE,
        related_name="wishlist_items",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "wishlist_items"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["guest", "property"],
                name="unique_guest_wishlist_property",
            ),
        ]

    def __str__(self):
        return f"{self.guest} - {self.property.title}"
