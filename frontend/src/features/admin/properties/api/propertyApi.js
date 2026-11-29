import api from "../../../../infrastructure/api/axios";

export const getAdminPropertiesApi = (page = 1, pageSize = 10) => {
    return api.get("/api/properties/admin/properties/", {
        params: {
            page,
            page_size: pageSize,
        },
    });
};