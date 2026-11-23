import axios from "axios";
import { tokenManager } from "../../services/tokenManager";

// ============================================================
// CONFIGURATION
// ============================================================

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

const REFRESH_URL =
  import.meta.env.VITE_API_REFRESH_URL ||
  "/api/auth/token/refresh/";

// ============================================================
// AXIOS INSTANCE
// ============================================================

const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000,
});

// ============================================================
// REFRESH LOCK
// Prevents multiple refresh requests simultaneously.
// ============================================================

let refreshPromise = null;

// ============================================================
// REQUEST INTERCEPTOR
// Attach access token to outgoing requests.
// ============================================================

api.interceptors.request.use(
  (config) => {
    const accessToken = tokenManager.getAccessToken();

    if (accessToken) {
      config.headers = config.headers || {};

      config.headers.Authorization =
        `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// ============================================================
// REFRESH ACCESS TOKEN
// ============================================================

async function refreshAccessToken() {
  const refreshToken = tokenManager.getRefreshToken();

  if (!refreshToken) {
    throw new Error("No refresh token available.");
  }

  const response = await axios.post(
    REFRESH_URL,
    {
      refresh: refreshToken,
    },
    {
      baseURL: BASE_URL,
      timeout: 10000,
      headers: {
        "Content-Type": "application/json",
      },
    }
  );

  const { access, refresh } = response.data;

  if (!access) {
    throw new Error(
      "Refresh response did not contain an access token."
    );
  }

  // Update access token
  tokenManager.setAccessToken(access);

  // If refresh rotation is enabled,
  // replace the old refresh token.
  if (refresh) {
    tokenManager.setRefreshToken(refresh);
  }

  return access;
}

// ============================================================
// RESTORE SESSION ON APPLICATION START
// ============================================================

export async function initializeAuth() {
  const refreshToken = tokenManager.getRefreshToken();

  if (!refreshToken) {
    return false;
  }

  try {
    await refreshAccessToken();
    return true;

  } catch (error) {
    tokenManager.clearTokens();
    return false;
  }
}
// ============================================================
// RESPONSE INTERCEPTOR
// Automatically refresh tokens on 401.
// ============================================================

api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    // --------------------------------------------------------
    // Ignore requests without a valid config.
    // --------------------------------------------------------

    if (!originalRequest) {
      return Promise.reject(error);
    }

    // --------------------------------------------------------
    // Only handle 401 errors.
    // --------------------------------------------------------

    if (error.response?.status !== 401) {
      return Promise.reject(error);
    }

    // --------------------------------------------------------
    // Prevent retry loops.
    // --------------------------------------------------------

    if (originalRequest._retry) {
      return Promise.reject(error);
    }

    // --------------------------------------------------------
    // Don't attempt to refresh the refresh endpoint itself.
    // --------------------------------------------------------

    if (
      originalRequest.url?.includes("token/refresh")
    ) {
      tokenManager.clearTokens();

      window.dispatchEvent(
        new Event("auth:logout")
      );

      return Promise.reject(error);
    }

    // --------------------------------------------------------
    // Don't refresh public authentication requests.
    // --------------------------------------------------------

    const publicAuthEndpoints = [
      "/login/",
      "/register/",
      "/verify-otp/",
      "/resend-otp/",
      "/forgot-password/",
      "/reset-password/",
    ];

    const isPublicAuthRequest =
      publicAuthEndpoints.some((endpoint) =>
        originalRequest.url?.includes(endpoint)
      );

    if (isPublicAuthRequest) {
      return Promise.reject(error);
    }

    // --------------------------------------------------------
    // Refresh only if a refresh token exists.
    // --------------------------------------------------------

    if (!tokenManager.getRefreshToken()) {
      tokenManager.clearTokens();

      window.dispatchEvent(
        new Event("auth:logout")
      );

      return Promise.reject(error);
    }

    // Mark request as retried.
    originalRequest._retry = true;

    // --------------------------------------------------------
    // REFRESH TOKEN
    // --------------------------------------------------------

    try {
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(
          () => {
            refreshPromise = null;
          }
        );
      }

      const newAccessToken = await refreshPromise;

      // Attach new access token to original request.
      originalRequest.headers =
        originalRequest.headers || {};

      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      // Retry original request.
      return api(originalRequest);

    } catch (refreshError) {
      tokenManager.clearTokens();

      window.dispatchEvent(
        new Event("auth:logout")
      );

      return Promise.reject(refreshError);
    }
  }
);

// ============================================================
// EXPORT
// ============================================================

export default api;