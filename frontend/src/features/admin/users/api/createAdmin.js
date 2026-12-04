import api from "../../../../infrastructure/api/axios";

export async function createAdminApi({ name, email, phone, password }) {
    const response = await api.post("/api/admin/create/", {
        name,
        email,
        phone,
        password,
    });

    return response.data;
}