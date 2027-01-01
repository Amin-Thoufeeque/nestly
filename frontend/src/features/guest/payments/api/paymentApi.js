import api from "../../../../infrastructure/api/axios";

export const createPaymentOrderApi = async ({
  bookingId,
  cancellationPolicyAccepted,
}) => {
  const payload = { booking_id: bookingId };
  if (typeof cancellationPolicyAccepted === "boolean") {
    payload.cancellation_policy_accepted = cancellationPolicyAccepted;
  }

  const response = await api.post("/api/payments/orders/", payload);
  return response.data;
};

export const verifyPaymentApi = async ({
  bookingId,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) => {
  const response = await api.post("/api/payments/verify/", {
    booking_id: bookingId,
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature,
  });

  return {
    status: response.status,
    data: response.data,
  };
};

export const getBookingPaymentStatusApi = async (bookingId) => {
  const response = await api.get(`/api/payments/bookings/${bookingId}/`);
  return response.data;
};
