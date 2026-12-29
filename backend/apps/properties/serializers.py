from django.db import transaction, models
from .models import AvailabilityBlock
from .models import Property
import cloudinary.uploader

from django.db import transaction

from rest_framework import serializers
from django.db import models, transaction
from .models import (
    Property,
    PropertyApproval,
    PropertyAmenity,
    PropertyPhoto,
    Amenity,
    State,
    District,
    City,
)


# =========================================================
# PROPERTY PHOTO READ SERIALIZER
# =========================================================
from rest_framework import serializers
from django.contrib.auth import get_user_model

from .models import Property, PropertyApproval

User = get_user_model()


# =========================================================
# PROPERTY OWNER SERIALIZER
# =========================================================

class PropertyOwnerSerializer(serializers.ModelSerializer):

    is_email_verified = serializers.BooleanField(read_only=True)
    is_blocked = serializers.BooleanField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "profile_picture_url",
            "role",
            "is_active",
            "is_email_verified",
            "is_blocked",
            "created_at",
        ]
        read_only_fields = fields


# =========================================================
# PROPERTY PHOTO READ SERIALIZER
# =========================================================

class PropertyPhotoSerializer(serializers.ModelSerializer):

    class Meta:
        model = PropertyPhoto
        fields = [
            "id",
            "url",
            "display_order",
            "is_cover",
        ]


# =========================================================
# PROPERTY AMENITY READ SERIALIZER
# =========================================================

class PropertyAmenityReadSerializer(serializers.ModelSerializer):

    name = serializers.SerializerMethodField()

    class Meta:
        model = PropertyAmenity
        fields = [
            "id",
            "name",
        ]

    def get_name(self, obj):
        if obj.amenity:
            return obj.amenity.name

        return obj.custom_name


# =========================================================
# PROPERTY READ SERIALIZER
# =========================================================


class PropertyReadSerializer(serializers.ModelSerializer):

    owner = PropertyOwnerSerializer(read_only=True)

    photos = PropertyPhotoSerializer(
        many=True,
        read_only=True,
    )

    amenities = PropertyAmenityReadSerializer(
        source="property_amenities",
        many=True,
        read_only=True,
    )

    city_name = serializers.SerializerMethodField()
    district_name = serializers.SerializerMethodField()
    state_name = serializers.SerializerMethodField()

    approval_status = serializers.SerializerMethodField()
    rejection_reason = serializers.SerializerMethodField()

    is_blocked = serializers.SerializerMethodField()
    block_reason = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            "id",
            "title",
            "description",

            # Owner
            "owner",

            # Location
            "state_name",
            "district_name",
            "city_name",
            "locality",
            "full_address",
            "pin_code",
            "latitude",
            "longitude",

            # Property details
            "price_per_night_paise",
            "max_guests",
            "bedrooms",
            "beds",
            "bathrooms",

            # JSON fields
            "features",
            "house_rules",

            # Status
            "operational_status",
            "approval_status",
            "rejection_reason",
            "is_blocked",
            "block_reason",

            # Ratings
            "avg_rating",
            "review_count",

            # Relationships
            "amenities",
            "photos",

            # Timestamps
            "created_at",
            "updated_at",
        ]

    # -------------------------
    # LOCATION
    # -------------------------

    def get_city_name(self, obj):
        return obj.city.name if obj.city else None

    def get_district_name(self, obj):
        if obj.city and obj.city.district:
            return obj.city.district.name
        return None

    def get_state_name(self, obj):
        if obj.city and obj.city.district and obj.city.district.state:
            return obj.city.district.state.name
        return None

    # -------------------------
    # APPROVAL
    # -------------------------

    def get_approval_status(self, obj):
        try:
            return obj.approval.status
        except PropertyApproval.DoesNotExist:
            return None

    def get_rejection_reason(self, obj):
        try:
            return obj.approval.rejection_reason
        except PropertyApproval.DoesNotExist:
            return None

    # -------------------------
    # BLOCKING
    # -------------------------

    def get_is_blocked(self, obj):
        return hasattr(obj, "block")

    def get_block_reason(self, obj):
        if hasattr(obj, "block"):
            return obj.block.reason
        return None
# =========================================================
# PROPERTY CREATE SERIALIZER
# =========================================================


class PropertyCreateSerializer(serializers.ModelSerializer):

    # -------------------------
    # LOCATION FIELDS
    # -------------------------

    state = serializers.PrimaryKeyRelatedField(
        queryset=State.objects.all(),
        write_only=True,
    )

    district = serializers.CharField(
        max_length=100,
        write_only=True,
    )

    city = serializers.CharField(
        max_length=100,
    )

    # -------------------------
    # AMENITIES
    # -------------------------

    amenities = serializers.ListField(
        child=serializers.CharField(max_length=100),
        required=False,
        write_only=True,
        default=list,
    )

    # -------------------------
    # IMAGES
    # -------------------------

    images = serializers.ListField(
        child=serializers.ImageField(),
        write_only=True,
        required=True,
    )

    cover_photo_index = serializers.IntegerField(
        write_only=True,
        required=True,
    )

    class Meta:
        model = Property
        fields = [
            "title",
            "description",

            # Location
            "state",
            "district",
            "city",
            "locality",
            "full_address",
            "pin_code",
            "latitude",
            "longitude",

            # Property details
            "price_per_night_paise",
            "max_guests",
            "bedrooms",
            "beds",
            "bathrooms",

            # JSON fields
            "features",
            "house_rules",

            # Amenities
            "amenities",

            # Images
            "images",
            "cover_photo_index",
        ]

    # =====================================================
    # LOCATION VALIDATION
    # =====================================================

    def validate_district(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "District name cannot be empty."
            )

        return value

    def validate_city(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "City name cannot be empty."
            )

        return value

    # =====================================================
    # AMENITY VALIDATION
    # =====================================================

    def validate_amenities(self, values):

        cleaned = []
        seen = set()

        for value in values:

            name = value.strip()

            if not name:
                raise serializers.ValidationError(
                    "Amenity names cannot be empty."
                )

            normalized = name.casefold()

            if normalized in seen:
                raise serializers.ValidationError(
                    "Duplicate amenities are not allowed."
                )

            seen.add(normalized)
            cleaned.append(name)

        return cleaned

    # =====================================================
    # IMAGE VALIDATION
    # =====================================================

    def validate_images(self, images):

        if not 4 <= len(images) <= 10:
            raise serializers.ValidationError(
                "You must upload between 4 and 10 images."
            )

        return images

    def validate_cover_photo_index(self, value):

        if value < 0:
            raise serializers.ValidationError(
                "Cover photo index cannot be negative."
            )

        return value

    # =====================================================
    # OBJECT VALIDATION
    # =====================================================

    def validate(self, attrs):

        images = attrs.get("images", [])
        cover_photo_index = attrs.get("cover_photo_index")

        if images and cover_photo_index is not None:

            if cover_photo_index >= len(images):
                raise serializers.ValidationError({
                    "cover_photo_index": (
                        "Cover photo index must correspond "
                        "to one of the uploaded images."
                    )
                })

        return attrs

    # =====================================================
    # LOCATION RESOLUTION
    # =====================================================

    @staticmethod
    def resolve_district(state, district_name):

        district = District.objects.filter(
            state=state,
            name__iexact=district_name,
        ).first()

        if district:
            return district

        return District.objects.create(
            state=state,
            name=district_name,
        )

    @staticmethod
    def resolve_city(district, city_name):

        city = City.objects.filter(
            district=district,
            name__iexact=city_name,
        ).first()

        if city:
            return city

        return City.objects.create(
            district=district,
            name=city_name,
        )

    # =====================================================
    # AMENITY RESOLUTION
    # =====================================================

    @staticmethod
    def resolve_amenity(amenity_name, owner):

        amenity = Amenity.objects.filter(
            name__iexact=amenity_name,
        ).first()

        if amenity:
            return amenity

        return Amenity.objects.create(
            name=amenity_name,
            description="",
            is_active=True,
            created_by=owner,
        )

    # =====================================================
    # CREATE PROPERTY
    # =====================================================

    def create(self, validated_data):

        request = self.context["request"]
        owner = request.user

        # Extract non-model fields
        state = validated_data.pop("state")
        district_name = validated_data.pop("district")
        city_name = validated_data.pop("city")

        amenity_names = validated_data.pop(
            "amenities",
            [],
        )

        images = validated_data.pop("images")
        cover_photo_index = validated_data.pop(
            "cover_photo_index"
        )

        uploaded_images = []

        try:

            with transaction.atomic():

                # -------------------------
                # RESOLVE LOCATION
                # -------------------------

                district = self.resolve_district(
                    state,
                    district_name,
                )

                city = self.resolve_city(
                    district,
                    city_name,
                )

                # -------------------------
                # UPLOAD IMAGES TO CLOUDINARY
                # -------------------------

                for image in images:

                    upload_result = cloudinary.uploader.upload(
                        image,
                        folder="nestly/properties",
                        resource_type="image",
                    )

                    uploaded_images.append({
                        "url": upload_result["secure_url"],
                        "public_id": upload_result["public_id"],
                    })

                # -------------------------
                # CREATE PROPERTY
                # -------------------------

                property_instance = Property.objects.create(
                    owner=owner,
                    city=city,
                    **validated_data,
                )

                # -------------------------
                # CREATE PENDING APPROVAL
                # -------------------------

                PropertyApproval.objects.create(
                    property=property_instance,
                    status="PENDING",
                )

                # -------------------------
                # RESOLVE & ATTACH AMENITIES
                # -------------------------

                for amenity_name in amenity_names:

                    amenity = self.resolve_amenity(
                        amenity_name,
                        owner,
                    )

                    PropertyAmenity.objects.get_or_create(
                        property=property_instance,
                        amenity=amenity,
                    )

                # -------------------------
                # CREATE PROPERTY PHOTOS
                # -------------------------

                photo_objects = []

                for index, image_data in enumerate(
                    uploaded_images
                ):

                    photo_objects.append(
                        PropertyPhoto(
                            property=property_instance,
                            cloudinary_public_id=(
                                image_data["public_id"]
                            ),
                            url=image_data["url"],
                            display_order=index,
                            is_cover=(
                                index == cover_photo_index
                            ),
                        )
                    )

                PropertyPhoto.objects.bulk_create(
                    photo_objects
                )

                return property_instance

        except Exception:

            # -------------------------
            # CLOUDINARY CLEANUP
            # -------------------------

            for image_data in uploaded_images:

                try:
                    cloudinary.uploader.destroy(
                        image_data["public_id"],
                        resource_type="image",
                    )

                except Exception:
                    pass

            raise

# =========================================================
# ADMIN PROPERTY APPROVAL SERIALIZER
# =========================================================


class AdminPropertyApprovalSerializer(serializers.ModelSerializer):

    property_details = PropertyReadSerializer(
        source="property",
        read_only=True,
    )

    reviewed_by_name = serializers.CharField(
        source="reviewed_by.name",
        read_only=True,
    )

    class Meta:
        model = PropertyApproval
        fields = [
            "id",
            "status",
            "property_details",
            "reviewed_by",
            "reviewed_by_name",
            "reviewed_at",
            "rejection_reason",
            "published_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

# =========================================================
# PROPERTY UPDATE SERIALIZER
# =========================================================


class PropertyUpdateSerializer(serializers.ModelSerializer):

    # =====================================================
    # LOCATION
    # =====================================================

    state = serializers.PrimaryKeyRelatedField(
        queryset=State.objects.all(),
        required=False,
        write_only=True,
    )

    district = serializers.CharField(
        max_length=100,
        required=False,
        write_only=True,
    )

    city = serializers.CharField(
        max_length=100,
        required=False,
    )

    # =====================================================
    # AMENITIES
    # =====================================================

    amenities = serializers.ListField(
        child=serializers.CharField(max_length=100),
        required=False,
        write_only=True,
    )

    # =====================================================
    # PHOTOS
    # =====================================================

    new_images = serializers.ListField(
        child=serializers.ImageField(),
        required=False,
        write_only=True,
    )

    remove_photo_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        write_only=True,
    )

    cover_photo_id = serializers.IntegerField(
        required=False,
        write_only=True,
    )

    cover_photo_index = serializers.IntegerField(
        required=False,
        write_only=True,
    )

    class Meta:
        model = Property

        fields = [
            "title",
            "description",

            # Location
            "state",
            "district",
            "city",
            "locality",
            "full_address",
            "pin_code",
            "latitude",
            "longitude",

            # Property details
            "price_per_night_paise",
            "max_guests",
            "bedrooms",
            "beds",
            "bathrooms",

            # JSON fields
            "features",
            "house_rules",

            # Amenities
            "amenities",

            # Photos
            "new_images",
            "remove_photo_ids",
            "cover_photo_id",
            "cover_photo_index",
        ]

    # =====================================================
    # FIELD VALIDATION
    # =====================================================

    def validate_district(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "District name cannot be empty."
            )

        return value

    def validate_city(self, value):

        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "City name cannot be empty."
            )

        return value

    def validate_amenities(self, values):

        cleaned = []
        seen = set()

        for value in values:

            name = value.strip()

            if not name:
                raise serializers.ValidationError(
                    "Amenity names cannot be empty."
                )

            normalized = name.casefold()

            if normalized in seen:
                raise serializers.ValidationError(
                    "Duplicate amenities are not allowed."
                )

            seen.add(normalized)
            cleaned.append(name)

        return cleaned

    def validate_new_images(self, images):

        if len(images) > 10:
            raise serializers.ValidationError(
                "You can upload a maximum of 10 new images at a time."
            )

        return images

    def validate_cover_photo_index(self, value):

        if value < 0:
            raise serializers.ValidationError(
                "Cover photo index cannot be negative."
            )

        return value

    # =====================================================
    # OBJECT VALIDATION
    # =====================================================

    def validate(self, attrs):

        instance = self.instance

        new_images = attrs.get("new_images", [])
        remove_photo_ids = attrs.get("remove_photo_ids", [])

        cover_photo_id = attrs.get("cover_photo_id")
        cover_photo_index = attrs.get("cover_photo_index")

        # -------------------------------------------------
        # Cover photo index
        # -------------------------------------------------

        if cover_photo_index is not None:

            if cover_photo_index >= len(new_images):

                raise serializers.ValidationError({
                    "cover_photo_index": (
                        "Cover photo index must correspond "
                        "to one of the newly uploaded images."
                    )
                })

        # -------------------------------------------------
        # Cover photo selection conflict
        # -------------------------------------------------

        if (
            cover_photo_id is not None
            and cover_photo_index is not None
        ):

            raise serializers.ValidationError({
                "cover_photo_id": (
                    "Specify either cover_photo_id or "
                    "cover_photo_index, not both."
                )
            })

        # -------------------------------------------------
        # Duplicate removal IDs
        # -------------------------------------------------

        if len(remove_photo_ids) != len(set(remove_photo_ids)):

            raise serializers.ValidationError({
                "remove_photo_ids": (
                    "Duplicate photo IDs are not allowed."
                )
            })

        # -------------------------------------------------
        # Validate removed photos
        # -------------------------------------------------

        existing_photo_ids = set(
            instance.photos.values_list("id", flat=True)
        )

        invalid_ids = (
            set(remove_photo_ids) - existing_photo_ids
        )

        if invalid_ids:

            raise serializers.ValidationError({
                "remove_photo_ids": (
                    "One or more photo IDs do not belong "
                    "to this property."
                )
            })

        # -------------------------------------------------
        # Cover photo ID validation
        # -------------------------------------------------

        if cover_photo_id is not None:

            if cover_photo_id not in existing_photo_ids:

                raise serializers.ValidationError({
                    "cover_photo_id": (
                        "This photo does not belong to the property."
                    )
                })

            if cover_photo_id in remove_photo_ids:

                raise serializers.ValidationError({
                    "cover_photo_id": (
                        "You cannot select a photo for the cover "
                        "that is being removed."
                    )
                })

        # -------------------------------------------------
        # Minimum photo count
        # -------------------------------------------------

        resulting_photo_count = (
            len(existing_photo_ids)
            - len(remove_photo_ids)
            + len(new_images)
        )

        if resulting_photo_count < 4:

            raise serializers.ValidationError({
                "images": (
                    "A property must have at least 4 photos."
                )
            })

        return attrs

    # =====================================================
    # LOCATION RESOLUTION
    # =====================================================

    def resolve_location(self, validated_data):

        instance = self.instance

        current_city = instance.city

        current_district = (
            current_city.district
            if current_city
            else None
        )

        current_state = (
            current_district.state
            if current_district
            else None
        )

        state = validated_data.pop(
            "state",
            current_state,
        )

        district_name = validated_data.pop(
            "district",
            current_district.name
            if current_district
            else None,
        )

        city_name = validated_data.pop(
            "city",
            current_city.name
            if current_city
            else None,
        )

        if not state or not district_name or not city_name:

            raise serializers.ValidationError({
                "location": (
                    "State, district and city are required "
                    "to update the location."
                )
            })

        district = PropertyCreateSerializer.resolve_district(
            state,
            district_name,
        )

        city = PropertyCreateSerializer.resolve_city(
            district,
            city_name,
        )

        return city

    # =====================================================
    # AMENITY RESOLUTION
    # =====================================================

    def update_amenities(
        self,
        property_instance,
        amenity_names,
    ):

        owner = property_instance.owner

        # Resolve first before deleting existing relationships
        resolved_amenities = []

        for amenity_name in amenity_names:

            amenity = PropertyCreateSerializer.resolve_amenity(
                amenity_name,
                owner,
            )

            resolved_amenities.append(amenity)

        # Replace existing relationships
        property_instance.property_amenities.all().delete()

        PropertyAmenity.objects.bulk_create(
            [
                PropertyAmenity(
                    property=property_instance,
                    amenity=amenity,
                )
                for amenity in resolved_amenities
            ]
        )

    # =====================================================
    # CLOUDINARY CLEANUP
    # =====================================================

    @staticmethod
    def delete_cloudinary_images(public_ids):

        for public_id in public_ids:

            try:

                cloudinary.uploader.destroy(
                    public_id,
                    resource_type="image",
                )

            except Exception:

                # Database remains committed.
                # Failed deletion can be retried later.
                pass

    # =====================================================
    # PHOTO MANAGEMENT
    # =====================================================

    def update_photos(
        self,
        property_instance,
        new_images,
        remove_photo_ids,
        cover_photo_id=None,
        cover_photo_index=None,
    ):

        uploaded_images = []

        try:

            # -------------------------------------------------
            # UPLOAD NEW IMAGES
            # -------------------------------------------------

            for image in new_images:

                upload_result = cloudinary.uploader.upload(
                    image,
                    folder="nestly/properties",
                    resource_type="image",
                )

                uploaded_images.append({
                    "url": upload_result["secure_url"],
                    "public_id": upload_result["public_id"],
                })

            # -------------------------------------------------
            # REMOVE EXISTING PHOTOS
            # -------------------------------------------------

            photos_to_remove = property_instance.photos.filter(
                id__in=remove_photo_ids,
            )

            removed_cover = photos_to_remove.filter(
                is_cover=True,
            ).exists()

            removed_public_ids = list(
                photos_to_remove.values_list(
                    "cloudinary_public_id",
                    flat=True,
                )
            )

            photos_to_remove.delete()

            # -------------------------------------------------
            # ADD NEW PHOTOS
            # -------------------------------------------------

            current_max_order = (
                property_instance.photos.aggregate(
                    max_order=models.Max("display_order"),
                )["max_order"] or -1
            )

            new_photo_objects = []

            for index, image_data in enumerate(uploaded_images):

                new_photo_objects.append(
                    PropertyPhoto(
                        property=property_instance,
                        cloudinary_public_id=image_data["public_id"],
                        url=image_data["url"],
                        display_order=current_max_order + index + 1,
                        is_cover=False,
                    )
                )

            created_photos = PropertyPhoto.objects.bulk_create(
                new_photo_objects,
            )

            # -------------------------------------------------
            # COVER PHOTO SELECTION
            # -------------------------------------------------

            if cover_photo_id is not None:

                property_instance.photos.update(
                    is_cover=False,
                )

                property_instance.photos.filter(
                    id=cover_photo_id,
                ).update(
                    is_cover=True,
                )

            elif cover_photo_index is not None:

                property_instance.photos.update(
                    is_cover=False,
                )

                new_cover = created_photos[cover_photo_index]

                new_cover.is_cover = True

                new_cover.save(
                    update_fields=["is_cover"],
                )

            elif removed_cover:

                fallback_photo = (
                    property_instance.photos.order_by(
                        "display_order",
                    ).first()
                )

                if fallback_photo:

                    property_instance.photos.update(
                        is_cover=False,
                    )

                    fallback_photo.is_cover = True

                    fallback_photo.save(
                        update_fields=["is_cover"],
                    )

            # -------------------------------------------------
            # DELETE CLOUDINARY IMAGES AFTER DB COMMIT
            # -------------------------------------------------

            if removed_public_ids:

                transaction.on_commit(
                    lambda public_ids=removed_public_ids: (
                        self.delete_cloudinary_images(
                            public_ids,
                        )
                    )
                )

        except Exception:

            # Cleanup newly uploaded images if operation fails
            for image_data in uploaded_images:

                try:

                    cloudinary.uploader.destroy(
                        image_data["public_id"],
                        resource_type="image",
                    )

                except Exception:
                    pass

            raise

    # =====================================================
    # UPDATE
    # =====================================================

    def update(self, instance, validated_data):

        amenity_names = validated_data.pop(
            "amenities",
            None,
        )

        new_images = validated_data.pop(
            "new_images",
            [],
        )

        remove_photo_ids = validated_data.pop(
            "remove_photo_ids",
            [],
        )

        cover_photo_id = validated_data.pop(
            "cover_photo_id",
            None,
        )

        cover_photo_index = validated_data.pop(
            "cover_photo_index",
            None,
        )

        location_changed = any(
            field in self.initial_data
            for field in ["state", "district", "city"]
        )

        with transaction.atomic():

            # -------------------------------------------------
            # LOCATION
            # -------------------------------------------------

            if location_changed:

                city = self.resolve_location(
                    validated_data,
                )

                instance.city = city

            # -------------------------------------------------
            # MODEL FIELDS
            # -------------------------------------------------

            for attr, value in validated_data.items():

                setattr(instance, attr, value)

            instance.save()

            # -------------------------------------------------
            # AMENITIES
            # -------------------------------------------------

            if amenity_names is not None:

                self.update_amenities(
                    instance,
                    amenity_names,
                )

            # -------------------------------------------------
            # PHOTOS
            # -------------------------------------------------

            if (
                new_images
                or remove_photo_ids
                or cover_photo_id is not None
                or cover_photo_index is not None
            ):

                self.update_photos(
                    property_instance=instance,
                    new_images=new_images,
                    remove_photo_ids=remove_photo_ids,
                    cover_photo_id=cover_photo_id,
                    cover_photo_index=cover_photo_index,
                )

        return instance


class PropertyDeleteSerializer(serializers.Serializer):

    def validate(self, attrs):
        property_obj = self.instance

        # Check approval status
        approval = getattr(property_obj, "approval", None)

        if not approval:
            raise serializers.ValidationError({
                "property": "This property has no approval record."
            })

        if approval.status != "REJECTED":
            raise serializers.ValidationError({
                "property": (
                    "Only rejected properties can be deleted."
                )
            })

        return attrs

    def delete_property(self):
        property_obj = self.instance

        # Collect Cloudinary public IDs before deleting DB records
        photos = list(property_obj.photos.all())

        public_ids = [
            photo.public_id
            for photo in photos
            if photo.public_id
        ]

        # Delete property and related DB records
        property_obj.delete()

        # Delete Cloudinary images after DB transaction commits
        transaction.on_commit(
            lambda: self.delete_cloudinary_images(public_ids)
        )

    @staticmethod
    def delete_cloudinary_images(public_ids):
        for public_id in public_ids:
            try:
                cloudinary.uploader.destroy(
                    public_id,
                    invalidate=True,
                )
            except Exception:
                pass


class PropertyReapplySerializer(serializers.Serializer):

    def validate(self, attrs):
        property_obj = self.instance

        approval = getattr(property_obj, "approval", None)

        if not approval:
            raise serializers.ValidationError(
                "Approval record does not exist."
            )

        if approval.status != "REJECTED":
            raise serializers.ValidationError(
                "Only rejected properties can be reapplied."
            )

        return attrs

    def save(self, **kwargs):
        property_obj = self.instance
        approval = property_obj.approval

        approval.status = "PENDING"
        approval.rejection_reason = ""
        approval.reviewed_by = None
        approval.reviewed_at = None
        approval.published_at = None

        approval.save(
            update_fields=[
                "status",
                "rejection_reason",
                "reviewed_by",
                "reviewed_at",
                "published_at",
                "updated_at",
            ]
        )

        return approval

# =========================================================
# PROPERTY AVAILABILITY BLOCK READ SERIALIZER
# =========================================================


from django.db.models import Q
from django.utils import timezone
from apps.bookings.models import BookingStatus

class AvailabilityBlockReadSerializer(serializers.ModelSerializer):

    class Meta:
        model = AvailabilityBlock
        fields = ["blocked_date"]
        read_only_fields = fields


# =========================================================
# PROPERTY DETAIL SERIALIZER
# =========================================================

class PropertyDetailSerializer(PropertyReadSerializer):

    availability_blocks = AvailabilityBlockReadSerializer(
        many=True,
        read_only=True,
    )
    booked_dates = serializers.SerializerMethodField()

    class Meta(PropertyReadSerializer.Meta):
        fields = PropertyReadSerializer.Meta.fields + [
            "availability_blocks",
            "booked_dates",
        ]

        read_only_fields = fields

    def get_booked_dates(self, obj):
        now = timezone.now()
        bookings = (
            obj.bookings.filter(
                Q(status=BookingStatus.CONFIRMED)
                | Q(status=BookingStatus.HOLD, hold_expires_at__gt=now)
            )
            .values("check_in_date", "check_out_date", "status")
            .order_by("check_in_date")
        )
        return [
            {
                "check_in_date": booking["check_in_date"].isoformat(),
                "check_out_date": booking["check_out_date"].isoformat(),
                "status": booking["status"],
            }
            for booking in bookings
        ]
