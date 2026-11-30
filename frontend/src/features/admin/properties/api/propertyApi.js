import api from "../../../../infrastructure/api/axios";

export const getAdminPropertiesApi = (page = 1, pageSize = 10) => {
    return api.get("/api/properties/admin/properties/", {
        params: {
            page,
            page_size: pageSize,
        },
    });
};

// Get approval list (optionally filter by status)
export const getAdminApprovalsApi = (status = null) => {
    return api.get("/api/properties/admin/approvals/", {
        params: status ? { status } : {},
    });
};

// Get a single approval detail
export const getAdminApprovalDetailApi = (id) => {
    return api.get(`/api/properties/admin/approvals/${id}/`);
};

// Approve or reject a property
export const reviewPropertyApprovalApi = (id, action, reason = "") => {
    return api.post(`/api/properties/admin/approvals/${id}/`, {
        action,
        reason,
    });
};