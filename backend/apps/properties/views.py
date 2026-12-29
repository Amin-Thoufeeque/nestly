from .serializers import (
    PropertyUpdateSerializer,
    PropertyReadSerializer,
)
from .serializers import PropertyDetailSerializer
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.generics import RetrieveAPIView
from .serializers import PropertyReapplySerializer
from .models import Property, PropertyApprovalHistory
from .serializers import PropertyDeleteSerializer
from django.shortcuts import get_object_or_404
from .serializers import PropertyUpdateSerializer, PropertyReadSerializer
from django.db import transaction
from .serializers import AdminPropertyApprovalSerializer
from .models import (
    PropertyApproval,
    PropertyApprovalHistory,
    PropertyApprovalStatus,
    PropertyApprovalAction,
)
from rest_framework.permissions import IsAdminUser
from django.utils import timezone
from django.db.models import Q
from .pagination import AdminPropertyPagination, GuestPropertyPagination
from .models import Property, PropertyOperationalStatus
from rest_framework.parsers import MultiPartParser, FormParser
from .models import Amenity

from rest_framework import serializers
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status

from .models import State, District, City
from .serializers import PropertyCreateSerializer

from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.authentication import JWTAuthentication
# =====================================
# STATE SERIALIZER
# =====================================


class StateSerializer(serializers.ModelSerializer):

    class Meta:
        model = State
        fields = ["id", "name"]


# =====================================
# DISTRICT SERIALIZER
# =====================================

class DistrictSuggestionSerializer(serializers.ModelSerializer):

    class Meta:
        model = District
        fields = ["id", "name"]


# =====================================
# CITY SERIALIZER
# =====================================

class CitySuggestionSerializer(serializers.ModelSerializer):

    class Meta:
        model = City
        fields = ["id", "name"]


# =====================================
# STATE LIST VIEW
# =====================================

class StateListView(ListAPIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    queryset = State.objects.all().order_by("name")
    serializer_class = StateSerializer
    permission_classes = [AllowAny]


# =====================================
# DISTRICT SUGGESTION VIEW
# =====================================

class DistrictSuggestionView(ListAPIView):

    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    serializer_class = DistrictSuggestionSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):

        search = self.request.query_params.get(
            "search", ""
        ).strip()

        state_id = self.request.query_params.get("state")

        if not search or not state_id:
            return District.objects.none()

        return District.objects.filter(
            state_id=state_id,
            name__icontains=search,
        ).order_by("name")[:10]


# =====================================
# CITY SUGGESTION VIEW
# =====================================

class CitySuggestionView(ListAPIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]
    serializer_class = CitySuggestionSerializer
    permission_classes = [AllowAny]

    def get_queryset(self):

        search = self.request.query_params.get(
            "search", ""
        ).strip()

        state_id = self.request.query_params.get("state")

        district_name = self.request.query_params.get(
            "district", ""
        ).strip()

        if not search or not state_id or not district_name:
            return City.objects.none()

        return City.objects.filter(
            district__state_id=state_id,
            district__name__iexact=district_name,
            name__icontains=search,
        ).order_by("name")[:10]


# =====================================
# PROPERTY CREATE VIEW
# =====================================


class PropertyCreateView(APIView):
    permission_classes = [IsAuthenticated]
    authentication_classes = [JWTAuthentication]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        data = request.data.copy()

        # Ensure amenities are treated as a list
        data.setlist("amenities", request.data.getlist("amenities"))

        serializer = PropertyCreateSerializer(
            data=data,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)

        property_instance = serializer.save()

        return Response(
            {
                "message": "Property submitted for approval successfully.",
                "property_id": property_instance.id,
                "approval_status": "PENDING",
            },
            status=status.HTTP_201_CREATED,
        )


class AmenitySuggestionView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        search = request.query_params.get(
            "search", ""
        ).strip()

        if len(search) < 2:
            return Response([])

        amenities = Amenity.objects.filter(
            is_active=True,
            name__icontains=search,
        ).order_by("name")[:10]

        return Response([
            {
                "id": amenity.id,
                "name": amenity.name,
            }
            for amenity in amenities
        ])


class OwnerPropertyListView(APIView):

    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):

        if request.user.role != "OWNER":
            return Response(
                {
                    "error": {
                        "code": "PERMISSION_DENIED",
                        "message": "Only property owners can access their properties.",
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        properties = (
            Property.objects
            .filter(owner=request.user)
            .select_related(
                "city",
                "city__district",
                "city__district__state",
                "approval",
                "block",
            )
            .prefetch_related(
                "photos",
                "property_amenities__amenity",
            )
            .order_by("-created_at")
        )

        serializer = PropertyReadSerializer(
            properties,
            many=True,
        )

        return Response(
            serializer.data,
            status=status.HTTP_200_OK,
        )


class AdminPropertyListView(APIView):

    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):

        # Admin authorization
        if request.user.role != "ADMIN":
            return Response(
                {
                    "error": {
                        "code": "PERMISSION_DENIED",
                        "message": "Only admins can access all properties.",
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        # Optimized queryset
        properties = (
            Property.objects
            .select_related(
                "owner",
                "city",
                "city__district",
                "city__district__state",
                "approval",
                "block",
            )
            .prefetch_related(
                "photos",
                "property_amenities__amenity",
            )
            .order_by("-created_at")
        )

        # Pagination
        paginator = AdminPropertyPagination()

        page = paginator.paginate_queryset(
            properties,
            request,
            view=self,
        )

        # Serialization
        serializer = PropertyReadSerializer(
            page,
            many=True,
        )

        return paginator.get_paginated_response(
            serializer.data
        )

# =========================================================
# ADMIN PROPERTY APPROVAL VIEW
# =========================================================


class AdminPropertyApprovalView(APIView):

    permission_classes = [IsAdminUser]

    def get_queryset(self):
        return PropertyApproval.objects.select_related(
            "property",
            "property__owner",
            "property__city",
            "property__city__district",
            "property__city__district__state",
            "reviewed_by",
            "property__approval",
            "property__block",
        ).prefetch_related(
            "property__property_amenities__amenity",
            "property__photos",
        )

    # -----------------------------------------------------
    # GET: LIST OR DETAIL
    # -----------------------------------------------------

    def get(self, request, pk=None):

        queryset = self.get_queryset()

        # Detail
        if pk is not None:
            approval = queryset.filter(pk=pk).first()

            if not approval:
                return Response(
                    {"message": "Approval record not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            serializer = AdminPropertyApprovalSerializer(approval)

            return Response(serializer.data)

        # List with optional status filter
        approval_status = request.query_params.get("status")

        if approval_status:
            approval_status = approval_status.upper()

            valid_statuses = [
                choice[0]
                for choice in PropertyApprovalStatus.choices
            ]

            if approval_status not in valid_statuses:
                return Response(
                    {"message": "Invalid approval status."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            queryset = queryset.filter(status=approval_status)

        queryset = queryset.order_by("-created_at")

        serializer = AdminPropertyApprovalSerializer(
            queryset,
            many=True,
        )

        return Response(serializer.data)

    # -----------------------------------------------------
    # POST: APPROVE OR REJECT
    # -----------------------------------------------------

    def post(self, request, pk):

        action = request.data.get("action", "").upper()
        reason = request.data.get("reason", "").strip()

        valid_actions = [
            PropertyApprovalAction.APPROVED,
            PropertyApprovalAction.REJECTED,
        ]

        if action not in valid_actions:
            return Response(
                {
                    "message": (
                        "Action must be APPROVED or REJECTED."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if action == PropertyApprovalAction.REJECTED and not reason:
            return Response(
                {
                    "message": (
                        "A rejection reason is required."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():

            approval = self.get_queryset().filter(
                pk=pk
            ).select_for_update(of=("self",)).first()

            if not approval:
                return Response(
                    {"message": "Approval record not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            if approval.status != PropertyApprovalStatus.PENDING:
                return Response(
                    {
                        "message": (
                            "This property has already been reviewed."
                        )
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            now = timezone.now()

            # ---------------------------------------------
            # APPROVE
            # ---------------------------------------------

            if action == PropertyApprovalAction.APPROVED:

                approval.status = PropertyApprovalStatus.APPROVED
                approval.reviewed_by = request.user
                approval.reviewed_at = now
                approval.rejection_reason = None
                approval.published_at = now

                history_action = PropertyApprovalAction.APPROVED
                history_reason = None

            # ---------------------------------------------
            # REJECT
            # ---------------------------------------------

            else:

                approval.status = PropertyApprovalStatus.REJECTED
                approval.reviewed_by = request.user
                approval.reviewed_at = now
                approval.rejection_reason = reason
                approval.published_at = None

                history_action = PropertyApprovalAction.REJECTED
                history_reason = reason

            approval.save()

            # ---------------------------------------------
            # APPROVAL HISTORY
            # ---------------------------------------------

            PropertyApprovalHistory.objects.create(
                property=approval.property,
                performed_by=request.user,
                action=history_action,
                reason=history_reason,
            )

        serializer = AdminPropertyApprovalSerializer(approval)

        return Response(
            {
                "message": (
                    "Property approved successfully."
                    if action == PropertyApprovalAction.APPROVED
                    else "Property rejected successfully."
                ),
                "approval": serializer.data,
            },
            status=status.HTTP_200_OK,
        )


class PropertyUpdateView(APIView):

    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):

        property_obj = get_object_or_404(
            Property.objects.select_related("owner"),
            pk=pk,
        )

        user = request.user

        # -------------------------------------------------
        # PERMISSIONS
        # -------------------------------------------------

        if user.is_staff:

            # Admin can update any property
            pass

        elif (
            user.role == "OWNER"
            and property_obj.owner_id == user.id
        ):

            # Owner can update their own property
            pass

        else:

            return Response(
                {
                    "error": {
                        "code": "PERMISSION_DENIED",
                        "message": (
                            "You are not allowed to "
                            "update this property."
                        ),
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        # -------------------------------------------------
        # SERIALIZATION
        # -------------------------------------------------

        serializer = PropertyUpdateSerializer(
            property_obj,
            data=request.data,
            partial=True,
            context={"request": request},
        )

        serializer.is_valid(
            raise_exception=True,
        )

        serializer.save()

        # -------------------------------------------------
        # RESPONSE
        # -------------------------------------------------

        response_serializer = PropertyReadSerializer(
            property_obj,
            context={"request": request},
        )

        return Response(
            {
                "message": "Property updated successfully.",
                "property": response_serializer.data,
            },
            status=status.HTTP_200_OK,
        )


class PropertyDeleteView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):

        property_obj = get_object_or_404(
            Property.objects.select_related("owner"),
            pk=pk,
        )

        user = request.user

        # Admin can delete rejected properties
        if user.is_staff:
            pass

        # Owner can delete only their own rejected properties
        elif user.role == "OWNER":
            if property_obj.owner_id != user.id:
                return Response(
                    {
                        "error": {
                            "code": "PERMISSION_DENIED",
                            "message": (
                                "You are not allowed to delete "
                                "this property."
                            ),
                        }
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

        else:
            return Response(
                {
                    "error": {
                        "code": "PERMISSION_DENIED",
                        "message": (
                            "You are not allowed to delete properties."
                        ),
                    }
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = PropertyDeleteSerializer(
            instance=property_obj,
        )

        serializer.is_valid(raise_exception=True)
        serializer.delete_property()

        return Response(
            {
                "message": "Rejected property deleted successfully."
            },
            status=status.HTTP_200_OK,
        )


class PropertyReapplyView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        with transaction.atomic():

            property_obj = get_object_or_404(
                Property.objects.select_for_update(),
                pk=pk,
                owner=request.user,
            )

            approval, created = PropertyApproval.objects.get_or_create(
                property=property_obj,
            )

            if approval.status != "REJECTED":
                return Response(
                    {
                        "message": "Only rejected properties can be reapplied."
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            approval.status = "PENDING"
            approval.rejection_reason = None
            approval.save()

            return Response(
                {
                    "message": "Property successfully resubmitted for approval.",
                    "approval_status": approval.status,
                },
                status=status.HTTP_200_OK,
            )


class PropertyDetailView(RetrieveAPIView):
    serializer_class = PropertyDetailSerializer
    permission_classes = [AllowAny]
    lookup_field = "pk"

    def get_queryset(self):
        return (
            Property.objects
            .select_related(
                "owner",
                "city",
                "city__district",
                "city__district__state",
                "approval",
                "block",
            )
            .prefetch_related(
                "photos",
                "property_amenities",
                "availability_blocks",
            )
        )

    def get_object(self):
        queryset = self.get_queryset()
        property_id = self.kwargs.get(self.lookup_field)

        try:
            property_obj = queryset.get(pk=property_id)
        except Property.DoesNotExist:
            raise NotFound("Property not found.")

        user = self.request.user

        # Admin can access any property
        if user.is_authenticated and (
            user.role == "ADMIN" or user.is_superuser
        ):
            return property_obj

        # Owner can access their own property regardless of approval status
        if user.is_authenticated and property_obj.owner_id == user.id:
            return property_obj

        # Public access: only approved, active and unblocked properties
        if (
            property_obj.operational_status == "ACTIVE"
            and property_obj.approval.status == "APPROVED"
            and not hasattr(property_obj, "block")
        ):
            return property_obj

        raise NotFound("Property not found.")


class GuestPropertyListView(ListAPIView):
    serializer_class = PropertyReadSerializer
    permission_classes = [AllowAny]
    pagination_class = GuestPropertyPagination

    def get_queryset(self):
        queryset = (
            Property.objects.filter(
                operational_status=PropertyOperationalStatus.ACTIVE,
                approval__status=PropertyApprovalStatus.APPROVED,
                block__isnull=True,
            )
            .select_related(
                "owner",
                "city",
                "city__district",
                "city__district__state",
                "approval",
                "block",
            )
            .prefetch_related(
                "photos",
                "property_amenities__amenity",
            )
            .order_by("-created_at")
        )

        search = self.request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(locality__icontains=search)
                | Q(city__name__icontains=search)
                | Q(city__district__name__icontains=search)
                | Q(city__district__state__name__icontains=search)
            )

        return queryset
