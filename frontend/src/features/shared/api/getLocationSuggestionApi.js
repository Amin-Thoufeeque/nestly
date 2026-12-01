import api from "../../../infrastructure/api/axios";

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

