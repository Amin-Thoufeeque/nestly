import api from "../../../../infrastructure/api/axios";

// Get owner profile details
export const getOwnerProfileApi = async () => {
    const response = await api.get("api/auth/profile/");
    return response.data;
};

// Update owner name and phone number
export const updateOwnerProfileApi = async ({ name, phone }) => {
    const response = await api.patch("api/auth/profile/", {
        name,
        phone,
    });

    return response.data;
};

// Update owner profile picture
export const updateOwnerProfilePictureApi = async (file) => {
    const formData = new FormData();

    formData.append("profile_picture", file);

    const response = await api.patch("api/auth/profile/", formData);

    return response.data;
};

// Get owner bank details
export const getOwnerBankDetailsApi = async () => {
    const response = await api.get("api/owner/bank-details/");
    return response.data;
};

// Update owner bank details
export const updateOwnerBankDetailsApi = async (data) => {
    const response = await api.patch("api/owner/bank-details/", {
        account_holder_name: data.account_holder_name,
        account_number: data.account_number,
        ifsc_code: data.ifsc_code,
        notification_preferences: data.notification_preferences,
    });

    return response.data;
};