import { useCallback, useEffect, useState } from "react";

import {
  cancelBookingHoldApi,
  createBookingHoldApi,
  getBookingHoldApi,
} from "../api/bookingApi";

function computeRemainingSeconds(expiresAtIso) {
  if (!expiresAtIso) return 0;
  const diffMs = Date.parse(expiresAtIso) - Date.now();
  return Math.max(0, Math.floor(diffMs / 1000));
}

function extractBookingError(err, fallback) {
  const status = err?.response?.status;
  const data = err?.response?.data;
  const apiError = data?.error;

  if (status === 401) {
    return "Your session has expired. Please sign in again to reserve dates.";
  }

  if (apiError?.details) {
    const firstKey = Object.keys(apiError.details)[0];
    const firstVal = apiError.details[firstKey];
    if (Array.isArray(firstVal) && firstVal.length > 0) {
      return firstVal[0];
    }
    if (typeof firstVal === "string") {
      return firstVal;
    }
  }

  return (
    apiError?.message ||
    data?.detail ||
    err?.message ||
    fallback
  );
}

export function useBookingHold() {
  const [hold, setHold] = useState(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!hold || hold.status !== "HOLD" || !hold.hold_expires_at) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      const next = computeRemainingSeconds(hold.hold_expires_at);
      setRemainingSeconds(next);
      if (next <= 0) {
        window.clearInterval(timer);
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [hold]);

  const startHold = useCallback(async (params) => {
    if (creating) return null;

    setCreating(true);
    setError("");

    try {
      const data = await createBookingHoldApi(params);
      const booking = data?.booking || null;
      setHold(booking);
      setRemainingSeconds(computeRemainingSeconds(booking?.hold_expires_at));
      return booking;
    } catch (err) {
      setError(
        extractBookingError(
          err,
          "Unable to reserve these dates right now. Please try again."
        )
      );
      return null;
    } finally {
      setCreating(false);
    }
  }, [creating]);

  const refreshHold = useCallback(async () => {
    if (!hold?.id) return null;

    try {
      const data = await getBookingHoldApi(hold.id);
      const booking = data?.booking || null;
      setHold(booking);
      setRemainingSeconds(computeRemainingSeconds(booking?.hold_expires_at));
      return booking;
    } catch (err) {
      setError(extractBookingError(err, "Unable to refresh hold status."));
      return null;
    }
  }, [hold]);

  const cancelHold = useCallback(async () => {
    if (!hold?.id || cancelling) return null;

    setCancelling(true);
    setError("");

    try {
      const data = await cancelBookingHoldApi(hold.id);
      const booking = data?.booking || null;
      setHold(booking);
      setRemainingSeconds(0);
      return booking;
    } catch (err) {
      setError(
        extractBookingError(err, "Unable to cancel booking hold.")
      );
      return null;
    } finally {
      setCancelling(false);
    }
  }, [hold, cancelling]);

  const resetHoldState = useCallback(() => {
    setHold(null);
    setRemainingSeconds(0);
    setError("");
  }, []);

  const hydrateHold = useCallback((booking) => {
    if (!booking) return;
    setHold(booking);
    setRemainingSeconds(computeRemainingSeconds(booking.hold_expires_at));
    setError("");
  }, []);

  const isExpired =
    Boolean(hold) &&
    (hold.status === "EXPIRED" ||
      (hold.status === "HOLD" && remainingSeconds <= 0));

  const isExpiringSoon =
    Boolean(hold) &&
    hold.status === "HOLD" &&
    remainingSeconds > 0 &&
    remainingSeconds <= 120;

  return {
    hold,
    remainingSeconds,
    isExpired,
    isExpiringSoon,
    creating,
    cancelling,
    error,
    startHold,
    refreshHold,
    cancelHold,
    resetHoldState,
    hydrateHold,
  };
}
