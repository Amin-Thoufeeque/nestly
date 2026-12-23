
import api from "../../../infrastructure/api/axios";

export const registerUser = async (userData) => {
  const response = await api.post(
    "/api/auth/register/",
    userData
  );

  return response.data;
};

export const loginUser = async (credentials) => {
  const response = await api.post(
    "/api/auth/login/",
    credentials
  );

  return response.data;
};

export const getGoogleAuthConfigApi = async () => {
  const response = await api.get("/api/auth/google/config/");
  return response.data;
};

export const googleAuthApi = async (payload) => {
  const response = await api.post("/api/auth/google/", payload);
  return response.data;
};

// Request password-reset OTP
export const forgotPasswordApi = async (email) => {
  const response = await api.post("api/auth/forgot-password/", {
    email,
  });

  return response.data;
};

// Get current authenticated user profile
export const getCurrentUserApi = async () => {
  const response = await api.get("/api/auth/profile/");

  return response.data;
};

// Reset password
export const resetPasswordApi = async (
  resetToken,
  password,
  confirmPassword
) => {
  const response = await api.post("api/auth/reset-password/", {
    reset_token: resetToken,
    password,
    confirm_password: confirmPassword,
  });

  return response.data;
};