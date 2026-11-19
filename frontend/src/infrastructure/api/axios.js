
import axios from "axios";
import { tokenManager } from "../../services/tokenManager"; 

const BASE_URL = import.meta.env.VITE_API_BASE_URL;

const REFRESH_URL =
  import.meta.env.VITE_API_REFRESH_URL ||
  "/api/token/refresh/";

const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000,
});

// Prevent multiple simultaneous refresh requests.
let refreshPromise = null;

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const accessToken = tokenManager.getAccessToken();

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Refresh access token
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
    throw new Error("Refresh response did not contain an access token.");
  }

  tokenManager.setAccessToken(access);

  // Supports SimpleJWT refresh token rotation.
  if (refresh) {
    tokenManager.setRefreshToken(refresh);
  }

  return access;
}

// Response interceptor
api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (!originalRequest || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    // Do not retry the same request repeatedly.
    if (originalRequest._retry) {
      return Promise.reject(error);
    }

    // Do not refresh when the refresh endpoint itself fails.
    if (originalRequest.url?.includes("token/refresh")) {
      tokenManager.clearTokens();
      window.dispatchEvent(new Event("auth:logout"));
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }

      const newAccessToken = await refreshPromise;

      originalRequest.headers =
        originalRequest.headers || {};

      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      return api(originalRequest);

    } catch (refreshError) {
      tokenManager.clearTokens();

      window.dispatchEvent(new Event("auth:logout"));

      return Promise.reject(refreshError);
    }
  }
);

export default api;
