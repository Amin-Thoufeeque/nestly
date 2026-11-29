from .pagination import AdminPropertyPagination
from .serializers import PropertyReadSerializer
from .models import Property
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
