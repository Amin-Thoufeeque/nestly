
from .utils.encryption import encrypt_value, decrypt_value
from .models import OwnerProfile
import logging
from .models import User
from django.db import transaction
import cloudinary
from rest_framework import serializers
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from .models import User, UserRole
from .validators import validate_person_name
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken


class UserRegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(
        write_only=True,
        min_length=8
    )

    confirm_password = serializers.CharField(
        write_only=True
    )

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "password",
            "confirm_password",
            "role",
        ]
        read_only_fields = ["id"]

    def validate_name(self, value):
        return validate_person_name(value)

    def validate_password(self, value):
        validate_password(value)
        return value

    def validate_email(self, value):
        value = value.strip().lower()

        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )

        return value

    def validate_phone(self, value):
        if User.objects.filter(phone=value).exists():
            raise serializers.ValidationError(
                "An account with this phone number already exists."
            )

        return value

    def validate_role(self, value):
        if value not in [UserRole.GUEST, UserRole.OWNER]:
            raise serializers.ValidationError(
                "You can only register as a Guest or Owner."
            )

        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": "Passwords do not match."
            })

        return attrs

    def create(self, validated_data):
        validated_data.pop("confirm_password")
        password = validated_data.pop("password")

        return User.objects.create_user(
            password=password,
            email=validated_data["email"],
            name=validated_data["name"],
            phone=validated_data["phone"],
            role=validated_data["role"],
            email_verified_at=None,
        )


class UserEmailVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField()

    otp = serializers.RegexField(
        regex=r"^[0-9]{6}$",
        error_messages={
            "invalid": "Enter a valid 6-digit OTP."
        }
    )

    def validate_email(self, value):
        return value.strip().lower()


class UserLoginSerializer(serializers.Serializer):
    email = serializers.EmailField()

    password = serializers.CharField(
        write_only=True
    )

    def validate(self, attrs):
        email = attrs["email"].strip().lower()
        password = attrs["password"]

        user = authenticate(
            request=self.context.get("request"),
            email=email,
            password=password
        )

        if not user:
            raise serializers.ValidationError(
                "Invalid email or password."
            )

        if not user.is_active or user.is_blocked:
            raise serializers.ValidationError(
                "Your account is inactive or blocked."
            )

        attrs["user"] = user
        return attrs


class CustomTokenRefreshSerializer(TokenRefreshSerializer):

    def validate(self, attrs):
        refresh_token = attrs.get("refresh")

        # Decode refresh token
        token = RefreshToken(refresh_token)

        # Get user ID from token
        user_id = token.get("user_id")

        # Retrieve user
        user = User.objects.filter(id=user_id).first()

        # Reject if user doesn't exist or is inactive/blocked
        if (
            not user
            or not user.is_active
            or user.is_blocked
        ):
            raise serializers.ValidationError(
                "Your account is inactive or blocked."
            )

        # Continue with standard SimpleJWT refresh process
        return super().validate(attrs)


class UserSerializer(serializers.ModelSerializer):
    email_verified = serializers.BooleanField(
        source="is_email_verified",
        read_only=True
    )

    has_password = serializers.SerializerMethodField()
    is_super_admin = serializers.BooleanField(
        source="is_superuser",
        read_only=True,
    )

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "role",
            "is_super_admin",
            "profile_picture_url",
            "email_verified",
            "has_password",
            "created_at",
        ]
        read_only_fields = fields

    def get_has_password(self, obj):
        return obj.has_usable_password()


class ResendOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        return value.strip().lower()


class AdminUserListSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()
    is_verified_owner = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "role",
            "status",
            "created_at",
            "is_verified_owner",
        ]

    def get_status(self, obj):
        if obj.blocked_at:
            return "BLOCKED"

        if not obj.is_active:
            return "INACTIVE"

        return "ACTIVE"

    def get_is_verified_owner(self, obj):
        if obj.role != UserRole.OWNER:
            return None

        # Replace this with your actual owner verification logic.
        return False


class AdminUserStatusSerializer(serializers.Serializer):

    action = serializers.ChoiceField(
        choices=["BLOCK", "UNBLOCK"]
    )


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        return value.strip().lower()


class VerifyPasswordResetOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    otp = serializers.CharField(max_length=6, min_length=6)

    def validate_email(self, value):
        return value.strip().lower()

    def validate_otp(self, value):
        if not value.isdigit():
            raise serializers.ValidationError("OTP must contain only digits.")

        return value


class ResetPasswordSerializer(serializers.Serializer):
    reset_token = serializers.CharField(write_only=True)

    password = serializers.CharField(
        write_only=True,
        min_length=8
    )

    confirm_password = serializers.CharField(
        write_only=True
    )

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": "Passwords do not match."
            })

        # Django's configured password validators
        validate_password(attrs["password"])

        return attrs


class AdminCreateSerializer(serializers.ModelSerializer):

    password = serializers.CharField(
        write_only=True,
        min_length=8
    )

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "password",
        ]
        read_only_fields = ["id"]

    def validate_name(self, value):
        return validate_person_name(value)

    def validate_email(self, value):
        value = value.strip().lower()

        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )

        return value

    def validate_phone(self, value):
        if User.objects.filter(phone=value).exists():
            raise serializers.ValidationError(
                "An account with this phone number already exists."
            )

        return value

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        request = self.context["request"]

        return User.objects.create_user(
            email=validated_data["email"],
            name=validated_data["name"],
            phone=validated_data["phone"],
            password=validated_data["password"],
            role=UserRole.ADMIN,
            is_super_admin=False,
            is_active=True,
            email_verified_at=None,
            created_by=request.user,
        )


logger = logging.getLogger(__name__)


class ProfileUpdateSerializer(serializers.ModelSerializer):
    profile_picture = serializers.ImageField(
        write_only=True,
        required=False,
    )

    remove_profile_picture = serializers.BooleanField(
        write_only=True,
        required=False,
        default=False,
    )

    profile_picture_url = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "phone",
            "profile_picture",
            "profile_picture_url",
            "remove_profile_picture",
        ]
        read_only_fields = ["id", "profile_picture_url"]

    def validate_name(self, value):
        return validate_person_name(value)

    def validate_phone(self, value):
        value = value.strip()

        queryset = User.objects.filter(phone=value)

        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)

        if queryset.exists():
            raise serializers.ValidationError(
                "An account with this phone number already exists."
            )

        return value

    def validate_profile_picture(self, image):
        if image.size > 5 * 1024 * 1024:
            raise serializers.ValidationError(
                "Profile picture must be smaller than 5 MB."
            )

        return image

    def validate(self, attrs):
        uploading = "profile_picture" in attrs
        removing = attrs.get("remove_profile_picture", False)

        if uploading and removing:
            raise serializers.ValidationError({
                "profile_picture": (
                    "Upload a new photo or remove the existing photo, "
                    "but do not do both."
                )
            })

        allowed_fields = {
            "name",
            "phone",
            "profile_picture",
            "remove_profile_picture",
        }

        if not allowed_fields.intersection(attrs):
            raise serializers.ValidationError(
                "Provide at least one field to update."
            )

        return attrs

    def update(self, instance, validated_data):
        new_image = validated_data.pop("profile_picture", None)
        remove_image = validated_data.pop(
            "remove_profile_picture",
            False,
        )

        old_public_id = instance.profile_picture_public_id
        uploaded_public_id = None

        try:
            if new_image:
                result = cloudinary.uploader.upload(
                    new_image,
                    folder="nestly/profiles",
                    resource_type="image",
                )

                uploaded_public_id = result["public_id"]

                instance.profile_picture_url = result["secure_url"]
                instance.profile_picture_public_id = uploaded_public_id

            elif remove_image:
                instance.profile_picture_url = None
                instance.profile_picture_public_id = None

            for field, value in validated_data.items():
                setattr(instance, field, value)

            with transaction.atomic():
                instance.save()

                if (
                    old_public_id
                    and old_public_id != uploaded_public_id
                    and (new_image or remove_image)
                ):
                    transaction.on_commit(
                        lambda: self.safe_delete_cloudinary_image(
                            old_public_id
                        )
                    )

            return instance

        except Exception:
            # If the database operation failed after uploading,
            # clean up the newly uploaded Cloudinary asset.
            if uploaded_public_id:
                self.safe_delete_cloudinary_image(
                    uploaded_public_id
                )

            raise

    @staticmethod
    def safe_delete_cloudinary_image(public_id):
        try:
            cloudinary.uploader.destroy(
                public_id,
                resource_type="image",
            )
        except Exception:
            # Do not let cleanup failure break a successful
            # profile update or delete a newly saved profile.
            logger.exception(
                "Failed to delete Cloudinary image: %s",
                public_id,
            )


class OwnerProfileSerializer(serializers.ModelSerializer):
    account_holder_name = serializers.CharField(
        write_only=True,
        required=False,
    )

    account_number = serializers.CharField(
        write_only=True,
        required=False,
    )

    ifsc_code = serializers.CharField(
        write_only=True,
        required=False,
    )

    account_holder_name_display = serializers.SerializerMethodField()
    masked_account_number = serializers.SerializerMethodField()
    masked_ifsc_code = serializers.SerializerMethodField()

    class Meta:
        model = OwnerProfile
        fields = [
            "account_holder_name",
            "account_holder_name_display",
            "account_number",
            "ifsc_code",
            "masked_account_number",
            "masked_ifsc_code",
            "notification_preferences",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "account_holder_name_display",
            "masked_account_number",
            "masked_ifsc_code",
            "created_at",
            "updated_at",
        ]

    def get_account_holder_name_display(self, obj):
        if not obj.bank_account_holder_encrypted:
            return None

        return decrypt_value(obj.bank_account_holder_encrypted)

    def validate_account_holder_name(self, value):
        value = value.strip()

        if not value:
            raise serializers.ValidationError(
                "Account holder name cannot be empty."
            )

        return value

    def validate_account_number(self, value):
        value = value.strip()

        if not value.isdigit():
            raise serializers.ValidationError(
                "Account number must contain digits only."
            )

        if not 9 <= len(value) <= 18:
            raise serializers.ValidationError(
                "Account number must contain 9 to 18 digits."
            )

        return value

    def validate_ifsc_code(self, value):
        value = value.strip().upper()

        import re

        if not re.fullmatch(r"^[A-Z]{4}0[A-Z0-9]{6}$", value):
            raise serializers.ValidationError(
                "Enter a valid IFSC code."
            )

        return value

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError(
                "Provide at least one field to update."
            )

        return attrs

    def get_masked_account_number(self, obj):
        if not obj.bank_account_number_encrypted:
            return None

        account_number = decrypt_value(
            obj.bank_account_number_encrypted
        )

        return f"****{account_number[-4:]}"

    def get_masked_ifsc_code(self, obj):
        if not obj.bank_ifsc_encrypted:
            return None

        ifsc = decrypt_value(obj.bank_ifsc_encrypted)

        return f"{ifsc[:4]}****"

    def update(self, instance, validated_data):
        account_holder_name = validated_data.pop(
            "account_holder_name",
            None,
        )

        account_number = validated_data.pop(
            "account_number",
            None,
        )

        ifsc_code = validated_data.pop(
            "ifsc_code",
            None,
        )

        if account_holder_name is not None:
            instance.bank_account_holder_encrypted = encrypt_value(
                account_holder_name
            )

        if account_number is not None:
            instance.bank_account_number_encrypted = encrypt_value(
                account_number
            )

        if ifsc_code is not None:
            instance.bank_ifsc_encrypted = encrypt_value(
                ifsc_code
            )

        for field, value in validated_data.items():
            setattr(instance, field, value)

        instance.save()

        return instance


class GoogleAuthSerializer(serializers.Serializer):
    code = serializers.CharField(required=False, allow_blank=False, trim_whitespace=True)
    id_token = serializers.CharField(required=False, allow_blank=False, trim_whitespace=True)
    role = serializers.ChoiceField(
        choices=[UserRole.GUEST, UserRole.OWNER],
        required=False,
        default=UserRole.GUEST,
    )

    def validate(self, attrs):
        if not attrs.get("code") and not attrs.get("id_token"):
            raise serializers.ValidationError(
                "Either an authorization code or a Google ID token is required."
            )
        return attrs
