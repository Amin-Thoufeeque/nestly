import api from "../../../../infrastructure/api/axios";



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


export const reapplyPropertyApi = (propertyId) => {
    return api.post(`/api/properties/${propertyId}/reapply/`);
};