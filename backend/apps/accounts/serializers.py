
from rest_framework import serializers
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from .models import User, UserRole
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

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "phone",
            "role",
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
