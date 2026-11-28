import api from "../../../../infrastructure/api/axios";

// =========================
// LOCATION APIs
// =========================

// Fetch all states
export const getStatesApi = async () => {
    const response = await api.get("api/properties/locations/states/");
    return response.data;
};

// Search districts based on state and search query
export const getDistrictSuggestionsApi = async (stateId, search) => {
    const response = await api.get("api/properties/locations/districts/", {
        params: {
            state: stateId,
            search,
        },
    });

    return response.data;
};

// Search cities based on state, district name, and search query
export const getCitySuggestionsApi = async (stateId, district, search) => {
    const response = await api.get("api/properties/locations/cities/", {
        params: {
            state: stateId,
            district,
            search,
        },
    });

    return response.data;
};

// =========================
// AMENITY APIs
// =========================

// Search amenity suggestions
export const getAmenitySuggestionsApi = async (search) => {
    const response = await api.get(
        "api/properties/suggestions/amenity",
        {
            params: { search },
        }
    );

    return response.data;
};

// =========================
// PROPERTY APIs
// =========================

// Create property
export const createPropertyApi = async (formData) => {
    const response = await api.post("api/properties/create/", formData);

    return response.data;
};

export const getMyPropertiesApi = async () => {
    const response = await api.get("api/properties/my-properties/");
    return response.data;
};