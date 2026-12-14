import api from "../../../../infrastructure/api/axios";

export const getAdminProfileApi = async () => {
    const response = await api.get("api/auth/profile/");
    return response.data;
};
export const updateAdminProfileApi = async (data) => {
    const response = await api.patch("api/auth/profile/", {
        name: data.name,
        phone: data.phone,
    });

    return response.data;
};

export const updateAdminProfilePhotoApi = async (file) => {
    const formData = new FormData();
    formData.append("profile_picture", file);

    const response = await api.patch("api/auth/profile/", formData);

    return response.data;
};
