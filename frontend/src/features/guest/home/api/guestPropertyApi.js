import api from "../../../../infrastructure/api/axios";

export const getApprovedPropertiesApi = async ({
  page = 1,
  pageSize = 8,
  search = "",
} = {}) => {
  const params = {
    page,
    page_size: pageSize,
  };

  const trimmedSearch = search.trim();
  if (trimmedSearch) {
    params.search = trimmedSearch;
  }

  const response = await api.get("/api/properties/public/", { params });
  return response.data;
};

export const getPropertyDetailApi = async (propertyId) => {
  const response = await api.get(`/api/properties/${propertyId}/`);
  return response.data;
};
