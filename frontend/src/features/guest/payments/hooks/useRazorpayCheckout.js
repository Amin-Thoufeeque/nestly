import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useUser } from "../../../../app/provider/UserContext";
import {
  createPaymentOrderApi,
  getBookingPaymentStatusApi,
  verifyPaymentApi,
} from "../api/paymentApi";
import { loadRazorpayScript } from "../utils/razorpayLoader";

const POLL_INTERVAL_MS = 3000;
const MAX_POLL_ATTEMPTS = 20;

const DEFINITIVE_BOOKING_STATES = new Set([
  "CONFIRMED",
  "COMPLETED",
  "EXPIRED",
  "CANCELLED",
]);

function extractPaymentErrorMessage(err, fallback) {
  const status = err?.response?.status;
  const data = err?.response?.data;
  const apiError = data?.error;

  if (status === 401) {
    return "Your session has expired. Please sign in again to complete payment.";
  }

  return apiError?.message || data?.detail || err?.message || fallback;
}

function isAmbiguousNetworkError(err) {
  if (!err?.response) {
    return true;
  }
  const status = err.response.status;
  return status === 408 || status === 502 || status === 503 || status === 504;
}

export function useRazorpayCheckout({ onConfirmed, onHoldExpired } = {}) {
  const navigate = useNavigate();
  const { user } = useUser();

  // Phases: IDLE | CREATING_ORDER | CHECKOUT_OPEN | VERIFYING | POLLING
  const [phase, setPhase] = useState("IDLE");
  const [paymentError, setPaymentError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const inFlightRef = useRef(false);
  const pollTimerRef = useRef(null);
  const mountedRef = useRef(true);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopPolling();
    };
  }, [stopPolling]);

  const navigateToConfirmation = useCallback(
    (bookingId) => {
      stopPolling();
      inFlightRef.current = false;
      if (mountedRef.current) {
        setPhase("IDLE");
        setStatusMessage("");
      }
      onConfirmed?.(bookingId);
      navigate(`/bookings/${bookingId}/confirmation`);
    },
    [navigate, onConfirmed, stopPolling]
  );

  const pollPaymentOutcome = useCallback(
    (bookingId, attempt = 1) => {
      stopPolling();
      if (!mountedRef.current) return;

      inFlightRef.current = true;
      setPhase("POLLING");
      setStatusMessage(
        "Confirming payment status with Nestly — please do not close or pay again..."
      );

      const checkStatus = async (currentAttempt) => {
        try {
          const statusData = await getBookingPaymentStatusApi(bookingId);
          if (!mountedRef.current) return;

          const bookingStatus = statusData?.booking_status;
          const paymentStatus = statusData?.payment_status;

          if (bookingStatus === "CONFIRMED" || bookingStatus === "COMPLETED") {
            navigateToConfirmation(bookingId);
            return;
          }

          if (bookingStatus === "EXPIRED") {
            inFlightRef.current = false;
            setPhase("IDLE");
            setStatusMessage("");
            setPaymentError(
              statusData?.refund_status
                ? "Your hold expired before capture. An automatic full refund has been queued."
                : "Your 15-minute reservation hold has expired."
            );
            onHoldExpired?.();
            return;
          }

          if (bookingStatus === "CANCELLED") {
            inFlightRef.current = false;
            setPhase("IDLE");
            setStatusMessage("");
            setPaymentError("This booking was cancelled.");
            return;
          }

          // If payment definitively failed or has not been authorized, allow retry while hold is valid
          if (
            bookingStatus === "HOLD" &&
            statusData?.can_retry_payment &&
            paymentStatus !== "AUTHORIZED" &&
            paymentStatus !== "CAPTURED"
          ) {
            inFlightRef.current = false;
            setPhase("IDLE");
            setStatusMessage("");
            if (paymentStatus === "FAILED") {
              setPaymentError(
                "Payment was declined by the bank. You can try again before the timer expires."
              );
            }
            return;
          }

          if (
            DEFINITIVE_BOOKING_STATES.has(bookingStatus) ||
            currentAttempt >= MAX_POLL_ATTEMPTS
          ) {
            inFlightRef.current = false;
            setPhase("IDLE");
            setStatusMessage("");
            setPaymentError(
              "Payment confirmation is still pending from your bank. We will email your confirmation shortly — please do not pay again."
            );
            return;
          }
        } catch {
          if (!mountedRef.current) return;
          if (currentAttempt >= MAX_POLL_ATTEMPTS) {
            inFlightRef.current = false;
            setPhase("IDLE");
            setStatusMessage("");
            setPaymentError(
              "Unable to verify payment status right now. Please check back in a moment before retrying."
            );
            return;
          }
        }

        pollTimerRef.current = window.setTimeout(
          () => checkStatus(currentAttempt + 1),
          POLL_INTERVAL_MS
        );
      };

      checkStatus(attempt);
    },
    [navigateToConfirmation, onHoldExpired, stopPolling]
  );

  const initiatePayment = useCallback(
    async ({
      bookingId,
      propertyTitle,
      policyAccepted,
      isHoldExpired,
    }) => {
      if (inFlightRef.current || phase !== "IDLE") {
        return;
      }

      setPaymentError("");
      setStatusMessage("");

      if (isHoldExpired) {
        setPaymentError(
          "Your 15-minute booking hold has expired. Please select dates again."
        );
        onHoldExpired?.();
        return;
      }

      if (!policyAccepted) {
        setPaymentError(
          "Please accept the Nestly cancellation policy before proceeding to payment."
        );
        return;
      }

      if (!bookingId) {
        setPaymentError("Booking hold is missing. Please reserve dates first.");
        return;
      }

      inFlightRef.current = true;
      setPhase("CREATING_ORDER");
      setStatusMessage("Preparing secure Razorpay checkout...");

      let RazorpayConstructor;
      let orderData;

      try {
        [RazorpayConstructor, orderData] = await Promise.all([
          loadRazorpayScript(),
          createPaymentOrderApi({
            bookingId,
            cancellationPolicyAccepted: true,
          }),
        ]);
      } catch (err) {
        inFlightRef.current = false;
        if (!mountedRef.current) return;

        const code = err?.response?.data?.error?.code;
        if (code === "BOOKING_ALREADY_CONFIRMED" || code === "ORDER_ALREADY_PAID") {
          pollPaymentOutcome(bookingId);
          return;
        }
        if (code === "BOOKING_HOLD_EXPIRED") {
          onHoldExpired?.();
        }

        setPhase("IDLE");
        setStatusMessage("");
        setPaymentError(
          extractPaymentErrorMessage(
            err,
            "Unable to initialize payment right now. Please try again."
          )
        );
        return;
      }

      if (!mountedRef.current) {
        inFlightRef.current = false;
        return;
      }

      let callbackInvoked = false;

      const options = {
        key: orderData.razorpay_key_id,
        amount: orderData.amount,
        currency: orderData.currency || "INR",
        name: "Nestly",
        description: propertyTitle
          ? `Stay at ${propertyTitle}`
          : `Booking #${bookingId}`,
        order_id: orderData.razorpay_order_id,
        prefill: {
          name: user?.name || "",
          email: user?.email || "",
          contact: user?.phone ? `+91${user.phone}` : "",
        },
        theme: {
          color: "#e08337",
        },
        handler: async (response) => {
          callbackInvoked = true;
          if (!mountedRef.current) return;

          setPhase("VERIFYING");
          setPaymentError("");
          setStatusMessage("Verifying payment and confirming your sanctuary...");

          try {
            const { status, data } = await verifyPaymentApi({
              bookingId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });

            if (!mountedRef.current) return;

            if (status === 200 && data?.booking_status === "CONFIRMED") {
              navigateToConfirmation(bookingId);
              return;
            }

            // 202 Accepted: AUTHORIZED awaiting capture — poll authoritative status
            pollPaymentOutcome(bookingId);
          } catch (err) {
            if (!mountedRef.current) return;

            // Uncertain network failure after payment succeeded in modal:
            // query authoritative backend status rather than allowing duplicate payment!
            if (isAmbiguousNetworkError(err)) {
              pollPaymentOutcome(bookingId);
              return;
            }

            const code = err?.response?.data?.error?.code;
            if (code === "LATE_PAYMENT_REFUND_INITIATED" || code === "BOOKING_HOLD_EXPIRED") {
              onHoldExpired?.();
            }

            inFlightRef.current = false;
            setPhase("IDLE");
            setStatusMessage("");
            setPaymentError(
              extractPaymentErrorMessage(
                err,
                "Payment verification failed. Please check your booking status before retrying."
              )
            );
          }
        },
        modal: {
          // Closing popup MUST NOT cancel the booking hold; check status once if uncertain.
          ondismiss: async () => {
            if (callbackInvoked || !mountedRef.current) return;

            try {
              const statusData = await getBookingPaymentStatusApi(bookingId);
              if (!mountedRef.current) return;

              if (statusData?.booking_status === "CONFIRMED") {
                navigateToConfirmation(bookingId);
                return;
              }
              if (
                statusData?.payment_status === "AUTHORIZED" ||
                statusData?.payment_status === "CAPTURED"
              ) {
                pollPaymentOutcome(bookingId);
                return;
              }
            } catch {
              // Ignore passive status check failure on dismiss
            }

            inFlightRef.current = false;
            if (mountedRef.current) {
              setPhase("IDLE");
              setStatusMessage("");
            }
          },
        },
      };

      try {
        const rzp = new RazorpayConstructor(options);
        rzp.on("payment.failed", (failureResp) => {
          if (!mountedRef.current) return;
          const desc =
            failureResp?.error?.description ||
            "Payment attempt failed. You may retry while your 15-minute hold remains active.";
          setPaymentError(desc);
        });

        setPhase("CHECKOUT_OPEN");
        setStatusMessage("Complete your payment in the Razorpay window...");
        rzp.open();
      } catch {
        inFlightRef.current = false;
        if (mountedRef.current) {
          setPhase("IDLE");
          setStatusMessage("");
          setPaymentError("Unable to open Razorpay Checkout window.");
        }
      }
    },
    [navigateToConfirmation, onHoldExpired, phase, pollPaymentOutcome, user]
  );

  const resetCheckoutError = useCallback(() => {
    setPaymentError("");
  }, []);

  const isBusy = phase !== "IDLE";

  return {
    phase,
    isBusy,
    paymentError,
    statusMessage,
    initiatePayment,
    pollPaymentOutcome,
    resetCheckoutError,
  };
}
