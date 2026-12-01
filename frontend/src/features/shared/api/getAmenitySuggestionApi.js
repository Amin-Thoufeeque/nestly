import api from "../../../infrastructure/api/axios";

export const getAmenitySuggestionsApi = async (search) => {
    const response = await api.get(
        "api/properties/suggestions/amenity",
        {
            params: { search },
        }
    );

    return response.data;
};
