from django.urls import path

from .views import (
    StateListView,
    DistrictSuggestionView,
    CitySuggestionView,
    PropertyCreateView,
    AmenitySuggestionView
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
]
