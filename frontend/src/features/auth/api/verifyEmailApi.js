
import api from "../../../infrastructure/api/axios";

export const verifyEmailApi = async (email, otp) => {
  const response = await api.post("/api/auth/verify-email/", {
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