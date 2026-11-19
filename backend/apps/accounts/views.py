from django.db.models import Q

from rest_framework import generics
from rest_framework.permissions import IsAdminUser
from rest_framework.exceptions import ValidationError

from .models import User, UserRole
from .serializers import AdminUserListSerializer
from .pagination import AdminUserPagination
from django.db import transaction

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.generics import RetrieveAPIView

from rest_framework_simplejwt.tokens import RefreshToken

from .models import OTPPurpose,User
from .serializers import (
    UserRegistrationSerializer,
    UserLoginSerializer,
    UserEmailVerificationSerializer,
    UserSerializer,
    ResendOTPSerializer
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


class UserProfileView(RetrieveAPIView):
    serializer_class = UserSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user


class ResendOTPView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ResendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"]
        print(email)
        user = User.objects.filter(email__iexact=email).first()
        print(user.email_verified_at)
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
