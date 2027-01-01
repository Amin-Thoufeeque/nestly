import api from "../../../../infrastructure/api/axios";

export const onboardOwnerRazorpayApi = async (kycPayload) => {
  const response = await api.post("/api/owner/razorpay/onboard/", kycPayload);
  return response.data;
};

export const getOwnerRazorpayStatusApi = async ({ sync = true } = {}) => {
  const response = await api.get("/api/owner/razorpay/status/", {
    params: { sync },
  });
  return response.data;
};
