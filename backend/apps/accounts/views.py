from .serializers import OwnerProfileSerializer
from .models import OwnerProfile
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import (
    MultiPartParser,
    FormParser,
    JSONParser,
)
from rest_framework.generics import RetrieveUpdateAPIView
from .serializers import ProfileUpdateSerializer
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.permissions import IsAuthenticated
from django.db.models import Q
from django.utils import timezone
from rest_framework import generics
from rest_framework.permissions import IsAdminUser
from rest_framework.exceptions import ValidationError, NotFound
from rest_framework_simplejwt.views import TokenRefreshView

from django.core import signing
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import User, UserRole
from .serializers import AdminUserListSerializer, AdminCreateSerializer, OwnerProfileSerializer
from .pagination import AdminUserPagination
from .permissions import IsSuperAdmin
from django.db import transaction

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.generics import RetrieveAPIView

from rest_framework_simplejwt.tokens import RefreshToken

from .models import OTPPurpose, User
from django.conf import settings
from .serializers import (
    UserRegistrationSerializer,
    UserLoginSerializer,
    UserEmailVerificationSerializer,
    UserSerializer,
    ResendOTPSerializer,
    ForgotPasswordSerializer,
    VerifyPasswordResetOTPSerializer,
    ResetPasswordSerializer,
    AdminUserStatusSerializer,
    CustomTokenRefreshSerializer,
    GoogleAuthSerializer,
)

from .services.google_auth_services import (
    GoogleAuthError,
    authenticate_google_user,
)

from .services.otp_services import (
    issue_email_otp,
    verify_email_otp,
    OTPRateLimitError,
)


class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = UserRegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            with transaction.atomic():
                user = serializer.save()

                otp_data = issue_email_otp(
                    user=user,
                    purpose=OTPPurpose.EMAIL_VERIFICATION,
                )

        except OTPRateLimitError as exc:
            return Response(
                {
                    "error": {
                        "code": exc.code,
                        "message": exc.message,
                        "meta": {
                            "retry_after_seconds": exc.retry_after
                        },
                    }
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        return Response(
            {
                "message": (
                    "Registration successful. We emailed you "
                    "a 6-digit code to verify your email."
                ),
                "user": UserSerializer(user).data,
                "otp_expires_in_seconds": otp_data["expires_in_seconds"],
                "resend_available_in_seconds": (
                    otp_data["resend_available_in_seconds"]
                ),
            },
            status=status.HTTP_201_CREATED,
        )


class VerifyEmailView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = UserEmailVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        result = verify_email_otp(
            email=serializer.validated_data["email"],
            otp=serializer.validated_data["otp"],
            purpose=OTPPurpose.EMAIL_VERIFICATION,
        )

        result_status = result["status"]

        if result_status == "SUCCESS":
            return Response(
                {
                    "message": "Your email has been verified."
                },
                status=status.HTTP_200_OK,
            )

        if result_status == "ALREADY_VERIFIED":
            return Response(
                {
                    "message": "Your email is already verified."
                },
                status=status.HTTP_200_OK,
            )

        error_responses = {
            "INVALID_OTP": {
                "message": "That code is incorrect.",
                "meta": {
                    "attempts_remaining": result["attempts_remaining"]
                },
            },
            "OTP_ATTEMPTS_EXCEEDED": {
                "message": (
                    "Too many incorrect attempts. "
                    "Please request a new code."
                ),
            },
            "OTP_EXPIRED": {
                "message": (
                    "Your code has expired. Please request a new one."
                ),
            },
            "OTP_NOT_FOUND": {
                "message": "No active verification code was found.",
            },
        }

        error = error_responses.get(result_status)

        if error is None:
            return Response(
                {
                    "error": {
                        "code": "OTP_VERIFICATION_FAILED",
                        "message": "Unable to verify your email.",
                    }
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response(
            {
                "error": {
                    "code": result_status,
                    **error,
                }
            },
            status=status.HTTP_400_BAD_REQUEST,
        )


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = UserLoginSerializer(
            data=request.data,
            context={"request": request}
        )

        serializer.is_valid(raise_exception=True)

        user = serializer.validated_data["user"]

        # Check email verification
        if not user.is_email_verified:
            return Response(
                {
                    "code": "EMAIL_NOT_VERIFIED",
                    "message": (
                        "Please verify your email before logging in. "
                    ),
                    "email": user.email,

                },
                status=status.HTTP_200_OK,
            )

        # Verified user: issue JWT tokens
        refresh = RefreshToken.for_user(user)

        return Response(
            {
                "message": "Login successful.",
                "user": UserSerializer(user).data,
                "tokens": {
                    "refresh": str(refresh),
                    "access": str(refresh.access_token),
                },
            },
            status=status.HTTP_200_OK,
        )


class CustomTokenRefreshView(TokenRefreshView):
    serializer_class = CustomTokenRefreshSerializer


class UserProfileView(RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]
    parser_classes = [
        MultiPartParser,
        FormParser,
        JSONParser,
    ]

    def get_object(self):
        return self.request.user

    def get_serializer_class(self):
        if self.request.method == "PATCH":
            return ProfileUpdateSerializer

        return UserSerializer


class ResendOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"]
        user = User.objects.filter(email__iexact=email).first()
        # Do not reveal whether an account exists or is already verified.
        if not user or user.email_verified_at:
            return Response(
                {
                    "message": (
                        "If the account is eligible, "
                        "a verification code will be sent."
                    )
                },
                status=status.HTTP_200_OK,
            )

        try:
            otp_data = issue_email_otp(
                user=user,
                purpose=OTPPurpose.EMAIL_VERIFICATION,
            )

        except OTPRateLimitError as exc:
            return Response(
                {
                    "error": {
                        "code": exc.code,
                        "message": exc.message,
                        "meta": {
                            "retry_after_seconds": exc.retry_after,
                        },
                    }
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        return Response(
            {
                "message": "A new verification code has been sent.",
                "otp_expires_in_seconds": otp_data[
                    "expires_in_seconds"
                ],
                "resend_available_in_seconds": otp_data[
                    "resend_available_in_seconds"
                ],
            },
            status=status.HTTP_200_OK,
        )


class ForgotPasswordView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"]

        user = User.objects.filter(email__iexact=email).first()

        if user and (not user.is_active or user.is_blocked):
            return Response(
                {
                    "error": {
                        "code": "ACCOUNT_BLOCKED",
                        "message": "Your account is inactive or blocked.",
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        # Only issue OTP if an eligible user exists.
        if user:
            try:
                issue_email_otp(
                    user=user,
                    purpose=OTPPurpose.PASSWORD_RESET,
                )

            except OTPRateLimitError:
                # Don't reveal account existence or rate-limit
                # details through this public endpoint.
                pass

        # Always return the same response.
        return Response(
            {
                "message": (
                    "If an account exists with this email, "
                    "a reset code has been sent."
                )
            },
            status=status.HTTP_200_OK,
        )


class VerifyPasswordResetOTPView(APIView):
    permission_classes = [AllowAny]

    RESET_TOKEN_SALT = "nestly.password-reset"

    def post(self, request):
        serializer = VerifyPasswordResetOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"]
        otp = serializer.validated_data["otp"]

        # Verify the OTP using the existing OTP service.
        result = verify_email_otp(
            email=email,
            otp=otp,
            purpose=OTPPurpose.PASSWORD_RESET,
        )

        verification_status = result["status"]

        # OTP successfully verified.
        if verification_status == "SUCCESS":

            user = User.objects.filter(email__iexact=email).first()

            if not user:
                return Response(
                    {
                        "error": {
                            "code": "INVALID_USER",
                            "message": "Unable to process password reset."
                        }
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if not user.is_active or user.is_blocked:
                return Response(
                    {
                        "error": {
                            "code": "ACCOUNT_BLOCKED",
                            "message": "Your account is inactive or blocked."
                        }
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            # Generate a temporary reset token.
            reset_token = signing.dumps(
                user.pk,
                salt=self.RESET_TOKEN_SALT,
            )

            return Response(
                {
                    "message": "OTP verified successfully.",
                    "reset_token": reset_token,
                    "expires_in": 600,
                },
                status=status.HTTP_200_OK,
            )

        # Invalid OTP.
        elif verification_status == "INVALID_OTP":
            return Response(
                {
                    "error": {
                        "code": "INVALID_OTP",
                        "message": "Invalid OTP.",
                        "attempts_remaining": result.get(
                            "attempts_remaining"
                        ),
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Maximum attempts exceeded.
        elif verification_status == "OTP_ATTEMPTS_EXCEEDED":
            return Response(
                {
                    "error": {
                        "code": "OTP_ATTEMPTS_EXCEEDED",
                        "message": "Maximum OTP attempts exceeded. Please request a new OTP."
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # OTP expired.
        elif verification_status == "OTP_EXPIRED":
            return Response(
                {
                    "error": {
                        "code": "OTP_EXPIRED",
                        "message": "OTP has expired. Please request a new OTP."
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # OTP not found.
        elif verification_status == "OTP_NOT_FOUND":
            return Response(
                {
                    "error": {
                        "code": "OTP_NOT_FOUND",
                        "message": "No valid OTP found. Please request a new OTP."
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Fallback for unexpected results.
        return Response(
            {
                "error": {
                    "code": "VERIFICATION_FAILED",
                    "message": "OTP verification failed."
                }
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


class ResetPasswordView(APIView):
    permission_classes = [AllowAny]

    RESET_TOKEN_SALT = "nestly.password-reset"

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        reset_token = serializer.validated_data["reset_token"]
        password = serializer.validated_data["password"]

        # Validate the reset token and its expiry
        try:
            user_id = signing.loads(
                reset_token,
                salt=self.RESET_TOKEN_SALT,
                max_age=600,  # 10 minutes
            )

        except signing.SignatureExpired:
            return Response(
                {
                    "error": {
                        "code": "RESET_TOKEN_EXPIRED",
                        "message": "Your reset session has expired. Please verify your OTP again."
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except signing.BadSignature:
            return Response(
                {
                    "error": {
                        "code": "INVALID_RESET_TOKEN",
                        "message": "Invalid password reset token."
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Find the user
        user = User.objects.filter(pk=user_id).first()

        if not user:
            return Response(
                {
                    "error": {
                        "code": "INVALID_RESET_TOKEN",
                        "message": "Invalid password reset token."
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not user.is_active or user.is_blocked:
            return Response(
                {
                    "error": {
                        "code": "ACCOUNT_BLOCKED",
                        "message": "Your account is inactive or blocked."
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        # Validate password against Django password validators
        try:
            validate_password(password, user=user)

        except Exception as exc:
            if isinstance(exc, serializers.ValidationError):
                return Response(
                    {
                        "error": {
                            "code": "INVALID_PASSWORD",
                            "message": exc.messages,
                        }
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            raise

        # Change password
        user.set_password(password)
        user.save(update_fields=["password"])

        return Response(
            {
                "message": "Password reset successfully."
            },
            status=status.HTTP_200_OK,
        )

# admin


class AdminUserListView(generics.ListAPIView):
    serializer_class = AdminUserListSerializer
    permission_classes = [IsAdminUser]
    pagination_class = AdminUserPagination

    def get_queryset(self):
        queryset = User.objects.filter(
            role__in=[UserRole.GUEST, UserRole.OWNER]
        ).order_by("-created_at")

        # Filter by role
        role = self.request.query_params.get("role")

        if role:
            role = role.upper()

            if role not in [UserRole.GUEST, UserRole.OWNER]:
                raise ValidationError({
                    "role": "Choose either GUEST or OWNER."
                })

            queryset = queryset.filter(role=role)

        # Filter by account status
        account_status = self.request.query_params.get("status")

        if account_status:
            account_status = account_status.upper()

            if account_status == "ACTIVE":
                queryset = queryset.filter(
                    is_active=True,
                    blocked_at__isnull=True
                )

            elif account_status == "BLOCKED":
                queryset = queryset.filter(
                    blocked_at__isnull=False
                )

            elif account_status == "INACTIVE":
                queryset = queryset.filter(
                    is_active=False,
                    blocked_at__isnull=True
                )

            else:
                raise ValidationError({
                    "status": "Choose ACTIVE, BLOCKED or INACTIVE."
                })

        # Search by name, email or phone
        search = self.request.query_params.get("search")

        if search:
            queryset = queryset.filter(
                Q(name__icontains=search)
                | Q(email__icontains=search)
                | Q(phone__icontains=search)
            )

        return queryset


class AdminUserStatusView(APIView):
    permission_classes = [IsAdminUser]

    def patch(self, request, user_id):

        serializer = AdminUserStatusSerializer(
            data=request.data
        )

        serializer.is_valid(raise_exception=True)

        action = serializer.validated_data["action"]

        # Only Guest and Owner accounts can be managed here.
        user = User.objects.filter(
            id=user_id,
            role__in=[UserRole.GUEST, UserRole.OWNER]
        ).first()

        if not user:
            raise NotFound("User not found.")

        with transaction.atomic():

            # Lock the row while changing account status.
            user = User.objects.select_for_update().get(
                id=user.id
            )

            if action == "BLOCK":

                if user.blocked_at is not None:
                    return Response(
                        {
                            "message": "User is already blocked.",
                            "status": "BLOCKED"
                        },
                        status=status.HTTP_200_OK
                    )

                user.blocked_at = timezone.now()

                user.save(
                    update_fields=["blocked_at", "updated_at"]
                )

                return Response(
                    {
                        "message": "User blocked successfully.",
                        "status": "BLOCKED"
                    },
                    status=status.HTTP_200_OK
                )

            elif action == "UNBLOCK":

                if user.blocked_at is None:
                    return Response(
                        {
                            "message": "User is not blocked.",
                            "status": "ACTIVE"
                        },
                        status=status.HTTP_200_OK
                    )

                user.blocked_at = None

                user.save(
                    update_fields=["blocked_at", "updated_at"]
                )

                return Response(
                    {
                        "message": "User unblocked successfully.",
                        "status": "ACTIVE"
                    },
                    status=status.HTTP_200_OK
                )


class AdminCreateView(generics.CreateAPIView):

    serializer_class = AdminCreateSerializer

    permission_classes = [
        IsAuthenticated,
        IsSuperAdmin,
    ]

    def create(self, request, *args, **kwargs):

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            with transaction.atomic():
                user = serializer.save()
                otp_data = issue_email_otp(
                    user=user,
                    purpose=OTPPurpose.EMAIL_VERIFICATION,
                )
        except OTPRateLimitError as exc:
            return Response(
                {
                    "error": {
                        "code": exc.code,
                        "message": exc.message,
                        "meta": {
                            "retry_after_seconds": exc.retry_after
                        },
                    }
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        return Response(
            {
                "message": (
                    "Admin account created. We emailed a 6-digit code "
                    "to verify the email address."
                ),
                "user": {
                    "id": user.id,
                    "name": user.name,
                    "email": user.email,
                    "phone": user.phone,
                    "role": user.role,
                    "email_verified": user.is_email_verified,
                    "created_at": user.created_at,
                },
                "otp_expires_in_seconds": otp_data["expires_in_seconds"],
                "resend_available_in_seconds": (
                    otp_data["resend_available_in_seconds"]
                ),
            },
            status=status.HTTP_201_CREATED,
        )


# owner


class OwnerBankDetailsView(APIView):
    permission_classes = [IsAuthenticated]

    def get_owner_profile(self, request):
        if request.user.role != UserRole.OWNER:
            return None

        owner_profile, _ = OwnerProfile.objects.get_or_create(
            user=request.user
        )

        return owner_profile

    def get(self, request):
        owner_profile = self.get_owner_profile(request)

        if not owner_profile:
            return Response(
                {"message": "Owner profile not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = OwnerProfileSerializer(owner_profile)

        return Response(serializer.data)

    def patch(self, request):
        owner_profile = self.get_owner_profile(request)

        if not owner_profile:
            return Response(
                {"message": "Owner profile not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = OwnerProfileSerializer(
            owner_profile,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data)


class GoogleAuthConfigView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(
            {
                "client_id": getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "") or "",
            },
            status=status.HTTP_200_OK,
        )


class GoogleAuthView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = GoogleAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        code = serializer.validated_data.get("code", "")
        raw_id_token = serializer.validated_data.get("id_token", "")
        requested_role = serializer.validated_data.get("role", UserRole.GUEST)

        try:
            google_user = authenticate_google_user(
                code=code,
                id_token=raw_id_token,
            )
        except GoogleAuthError as exc:
            return Response(
                {
                    "error": {
                        "code": exc.code,
                        "message": exc.message,
                    }
                },
                status=exc.status_code,
            )

        email = google_user["email"]
        user = User.objects.filter(email__iexact=email).first()
        is_new_user = False

        if user:
            if not user.is_active or user.is_blocked:
                return Response(
                    {
                        "error": {
                            "code": "ACCOUNT_DISABLED",
                            "message": "Your account is inactive or blocked.",
                        }
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            fields_to_update = []
            if not user.is_email_verified:
                user.email_verified_at = timezone.now()
                fields_to_update.append("email_verified_at")
            if not user.profile_picture_url and google_user.get("picture"):
                user.profile_picture_url = google_user["picture"]
                fields_to_update.append("profile_picture_url")

            if fields_to_update:
                user.save(update_fields=fields_to_update)
        else:
            is_new_user = True
            user = User.objects.create_user(
                email=email,
                name=google_user["name"],
                phone=None,
                password=None,
                role=requested_role,
                email_verified_at=timezone.now(),
                profile_picture_url=google_user.get("picture"),
            )

        refresh = RefreshToken.for_user(user)

        return Response(
            {
                "message": "Login successful.",
                "user": UserSerializer(user).data,
                "tokens": {
                    "refresh": str(refresh),
                    "access": str(refresh.access_token),
                },
                "is_new_user": is_new_user,
            },
            status=status.HTTP_200_OK,
        )
