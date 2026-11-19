
import api from "../../../../infrastructure/api/axios";

const ADMIN_USERS_ENDPOINT = "/api/auth/admin/users/";

/**
 * Get paginated users with optional filters.
 *
 * @param {Object} params
 * @param {number} params.page
 * @param {number} params.pageSize
 * @param {string} params.role - OWNER or GUEST
 * @param {string} params.status - ACTIVE, BLOCKED or INACTIVE
 * @param {string} params.search
 */
export const getAdminUsers = async ({
  page = 1,
  pageSize = 10,
  role,
  status,
  search,
} = {}) => {
  const params = {
    page,
    page_size: pageSize,
  };

  if (role) params.role = role;
  if (status) params.status = status;
  if (search?.trim()) params.search = search.trim();

  const response = await api.get(ADMIN_USERS_ENDPOINT, {
    params,
  });

  return response.data;
};

/**
 * Get individual user details.
 */
export const getAdminUserById = async (userId) => {
  if (!userId) {
    throw new Error("User ID is required.");
  }

  const response = await api.get(
    `${ADMIN_USERS_ENDPOINT}${userId}/`
  );

  return response.data;
};

/**
 * Block a user.
 */
export const blockAdminUser = async (userId) => {
  const response = await api.post(
    `${ADMIN_USERS_ENDPOINT}${userId}/block/`
  );

  return response.data;
};

/**
 * Unblock a user.
 */
export const unblockAdminUser = async (userId) => {
  const response = await api.post(
    `${ADMIN_USERS_ENDPOINT}${userId}/unblock/`
  );

  return response.data;
};

const adminApi = {
  getAdminUsers,
  getAdminUserById,
  blockAdminUser,
  unblockAdminUser,
};

export default adminApi;
