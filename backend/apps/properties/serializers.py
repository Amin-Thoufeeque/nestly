import cloudinary.uploader

from django.db import transaction

from rest_framework import serializers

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
