import api from "../../../infrastructure/api/axios";


export const updatePropertyApi = (propertyId, formData) => {
    return api.patch(
        `/api/properties/${propertyId}/update/`,
        formData,
        {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        }
    );
};

export const getPropertyDetailsApi = (propertyId) => {
    return api.get(`/api/properties/${propertyId}/`);
};