from django.urls import path

from .views import (
    StateListView,
    DistrictSuggestionView,
    CitySuggestionView,
    PropertyCreateView,
    AmenitySuggestionView,
    OwnerPropertyListView,
    AdminPropertyListView,
    AdminPropertyApprovalView,
    PropertyUpdateView,
    PropertyDeleteView,
    PropertyReapplyView,
    PropertyDetailView,
    GuestPropertyListView,
)

urlpatterns = [
    # Location APIs
    path(
        "locations/states/",
        StateListView.as_view(),
        name="state-list",
    ),
    path(
        "locations/districts/",
        DistrictSuggestionView.as_view(),
        name="district-suggestions",
    ),
    path(
        "locations/cities/",
        CitySuggestionView.as_view(),
        name="city-suggestions",
    ),

    path(
        "suggestions/amenity",
        AmenitySuggestionView.as_view(),
        name="amenity-suggestions",
    ),

    # Property APIs
    path(
        "create/",
        PropertyCreateView.as_view(),
        name="property-create",
    ),

    path(
        "my-properties/",
        OwnerPropertyListView.as_view(),
        name="owner-properties",
    ),

    path(
        "admin/properties/",
        AdminPropertyListView.as_view(),
        name="admin-properties",
    ),
    path(
        "admin/approvals/",
        AdminPropertyApprovalView.as_view(),
        name="admin-property-approvals",
    ),
    path(
        "admin/approvals/<int:pk>/",
        AdminPropertyApprovalView.as_view(),
        name="admin-property-approval-detail",
    ),
    path(
        "<int:pk>/update/",
        PropertyUpdateView.as_view(),
        name="property-update",
    ),
    path(
        "<int:pk>/delete/",
        PropertyDeleteView.as_view(),
        name="property-delete",
    ),
    path(
        "<int:pk>/reapply/",
        PropertyReapplyView.as_view(),
        name="property-reapply",
    ),
    path(
        "public/",
        GuestPropertyListView.as_view(),
        name="guest-property-list",
    ),
    path("<int:pk>/", PropertyDetailView.as_view(), name="property-detail"),
]
