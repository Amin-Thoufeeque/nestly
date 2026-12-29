import api from "../../../../infrastructure/api/axios";

export const createBookingHoldApi = async ({
  propertyId,
  checkInDate,
  checkOutDate,
  guestCount,
  cancellationPolicyAccepted = false,
}) => {
  const response = await api.post("/api/bookings/holds/", {
    property_id: propertyId,
    check_in_date: checkInDate,
    check_out_date: checkOutDate,
    guest_count: guestCount,
    cancellation_policy_accepted: cancellationPolicyAccepted,
  });

  return response.data;
};

export const getBookingHoldApi = async (bookingId) => {
  const response = await api.get(`/api/bookings/${bookingId}/`);
  return response.data;
};

export const cancelBookingHoldApi = async (bookingId) => {
  const response = await api.post(`/api/bookings/${bookingId}/cancel/`);
  return response.data;
};
