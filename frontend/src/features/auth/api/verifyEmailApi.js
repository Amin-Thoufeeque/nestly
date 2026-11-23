
import api from "../../../infrastructure/api/axios";

export const verifyEmailApi = async (email, otp) => {
  const response = await api.post("api/auth/verify-email/", {
    email,
    otp,
  });

  return response.data;
};

export const resendOtpApi = async (email) => {
  const response = await api.post("api/auth/resend-otp/", {
    email,
  });

  return response.data;
};

// Verify password-reset OTP
export const verifyPasswordResetOtpApi = async (email, otp) => {
  const response = await api.post("api/auth/verify-reset-otp/", {
    email,
    otp,
  });

  return response.data;
};

// Resend password-reset OTP
export const resendPasswordResetOtpApi = async (email) => {
  const response = await api.post("api/auth/forgot-password/", {
    email,
  });

  return response.data;
};