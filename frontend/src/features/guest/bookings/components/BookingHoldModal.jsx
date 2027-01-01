import { useState } from "react";
import {
  AlertTriangle,
  Clock,
  LoaderCircle,
  ShieldCheck,
  X,
} from "lucide-react";

import { useBookingHold } from "../hooks/useBookingHold";
import { useRazorpayCheckout } from "../../payments/hooks/useRazorpayCheckout";

function formatCountdown(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatInrFromPaise(paise) {
  const rupees = Number(paise || 0) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(rupees);
}

function getDefaultDates() {
  const checkIn = new Date();
  checkIn.setDate(checkIn.getDate() + 1);
  const checkOut = new Date(checkIn);
  checkOut.setDate(checkOut.getDate() + 2);

  return {
    checkIn: checkIn.toISOString().slice(0, 10),
    checkOut: checkOut.toISOString().slice(0, 10),
  };
}

export default function BookingHoldModal({ stay, onClose }) {
  const defaults = getDefaultDates();
  const [checkInDate, setCheckInDate] = useState(defaults.checkIn);
  const [checkOutDate, setCheckOutDate] = useState(defaults.checkOut);
  const [guestCount, setGuestCount] = useState(2);
  const [policyAccepted, setPolicyAccepted] = useState(true);

  const {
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
  } = useBookingHold();

  const {
    isBusy: paymentBusy,
    paymentError,
    statusMessage,
    initiatePayment,
    resetCheckoutError,
  } = useRazorpayCheckout({
    onConfirmed: () => {
      resetHoldState();
      onClose();
    },
    onHoldExpired: () => {
      refreshHold();
    },
  });

  if (!stay) return null;

  const handleStartCheckout = async (e) => {
    e.preventDefault();
    resetCheckoutError();
    await startHold({
      propertyId: stay.id,
      checkInDate,
      checkOutDate,
      guestCount: Number(guestCount),
      cancellationPolicyAccepted: policyAccepted,
    });
  };

  const handleDismissModal = () => {
    if (paymentBusy) return;
    resetCheckoutError();
    resetHoldState();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Reserve ${stay.name}`}
    >
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#0d1916] p-6 text-nestly-text shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-nestly-amber">
              Temporary Checkout Hold
            </p>
            <h3 className="mt-1 font-grotesk text-xl font-semibold text-nestly-text">
              {stay.name}
            </h3>
            <p className="text-xs text-nestly-muted/70">
              {stay.region}, {stay.location}
            </p>
          </div>

          <button
            type="button"
            onClick={handleDismissModal}
            disabled={paymentBusy}
            aria-label="Close reservation dialog"
            className="rounded-full p-2 text-nestly-muted transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X size={16} />
          </button>
        </div>

        {!hold ? (
          <form onSubmit={handleStartCheckout} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-nestly-muted/70">
                  Check-in
                </span>
                <input
                  type="date"
                  value={checkInDate}
                  onChange={(e) => setCheckInDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#08120f] px-3 py-2 text-xs text-nestly-text outline-none focus:border-nestly-primary"
                />
              </label>

              <label className="block text-xs">
                <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-nestly-muted/70">
                  Check-out
                </span>
                <input
                  type="date"
                  value={checkOutDate}
                  onChange={(e) => setCheckOutDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#08120f] px-3 py-2 text-xs text-nestly-text outline-none focus:border-nestly-primary"
                />
              </label>
            </div>

            <label className="block text-xs">
              <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-nestly-muted/70">
                Guests
              </span>
              <input
                type="number"
                min={1}
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
                required
                className="w-full rounded-xl border border-white/10 bg-[#08120f] px-3 py-2 text-xs text-nestly-text outline-none focus:border-nestly-primary"
              />
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-nestly-muted">
              <input
                type="checkbox"
                checked={policyAccepted}
                onChange={(e) => setPolicyAccepted(e.target.checked)}
                className="h-4 w-4 accent-[#e08337]"
              />
              I accept the Nestly cancellation policy.
            </label>

            {error && (
              <p
                role="alert"
                className="rounded-xl bg-red-500/10 p-3 text-xs text-red-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={creating}
              className="flex h-11 w-full items-center justify-center rounded-full bg-nestly-primary text-xs font-bold text-[#17201c] transition hover:bg-nestly-amber disabled:cursor-not-allowed disabled:opacity-60"
            >
              {creating ? "Reserving dates..." : "Start 15-Minute Hold"}
            </button>
          </form>
        ) : (
          <div className="mt-5 space-y-4">
            <div
              className={`flex items-center justify-between rounded-2xl border p-4 ${
                isExpired
                  ? "border-red-500/30 bg-red-500/10 text-red-200"
                  : isExpiringSoon
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
              }`}
            >
              <div className="flex items-center gap-2.5 text-xs font-semibold">
                {isExpired || isExpiringSoon ? (
                  <AlertTriangle size={16} />
                ) : (
                  <Clock size={16} />
                )}
                <span>
                  {isExpired
                    ? "Hold expired"
                    : isExpiringSoon
                      ? "Hurry — hold expiring soon"
                      : "Dates temporarily locked"}
                </span>
              </div>

              <span className="font-mono text-base font-bold">
                {formatCountdown(remainingSeconds)}
              </span>
            </div>

            <div className="space-y-2 rounded-2xl border border-white/10 bg-[#08120f] p-4 text-xs">
              <div className="flex justify-between">
                <span className="text-nestly-muted/70">Booking ID</span>
                <span className="font-semibold">#{hold.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-nestly-muted/70">Status</span>
                <span className="font-semibold">
                  {isExpired ? "EXPIRED" : hold.status}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-nestly-muted/70">Dates</span>
                <span>
                  {hold.check_in_date} → {hold.check_out_date} ({hold.nights} nights)
                </span>
              </div>
              <div className="flex justify-between border-t border-white/10 pt-2">
                <span className="text-nestly-muted/70">Total</span>
                <span className="font-semibold text-nestly-amber">
                  {formatInrFromPaise(hold.total_amount_paise)}
                </span>
              </div>
            </div>

            {!isExpired && hold.status === "HOLD" && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-nestly-muted">
                <input
                  type="checkbox"
                  checked={policyAccepted}
                  disabled={paymentBusy}
                  onChange={(e) => {
                    resetCheckoutError();
                    setPolicyAccepted(e.target.checked);
                  }}
                  className="h-4 w-4 accent-[#e08337]"
                />
                I accept the Nestly cancellation policy.
              </label>
            )}

            {statusMessage && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-nestly-amber/30 bg-nestly-amber/10 p-3 text-xs text-nestly-amber"
              >
                <LoaderCircle size={15} className="shrink-0 animate-spin" />
                <span>{statusMessage}</span>
              </div>
            )}

            {isExpired && (
              <p
                role="alert"
                className="rounded-xl bg-red-500/10 p-3 text-xs text-red-300"
              >
                Your 15-minute reservation hold has expired. Please start a new
                hold to check current availability.
              </p>
            )}

            {(error || paymentError) && (
              <p
                role="alert"
                className="rounded-xl bg-red-500/10 p-3 text-xs text-red-300"
              >
                {paymentError || error}
              </p>
            )}

            <div className="flex gap-3">
              {!isExpired && hold.status === "HOLD" ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      resetCheckoutError();
                      cancelHold();
                    }}
                    disabled={cancelling || paymentBusy}
                    className="flex h-11 flex-1 items-center justify-center rounded-full border border-white/15 text-xs font-semibold text-nestly-text transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {cancelling ? "Cancelling..." : "Cancel Hold"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      initiatePayment({
                        bookingId: hold.id,
                        propertyTitle: stay.name,
                        policyAccepted,
                        isHoldExpired: isExpired,
                      })
                    }
                    disabled={paymentBusy || cancelling}
                    className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-nestly-primary text-xs font-bold text-[#17201c] transition hover:bg-nestly-amber disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    {paymentBusy ? (
                      <>
                        <LoaderCircle size={14} className="animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <ShieldCheck size={14} />
                        Pay Now
                      </>
                    )}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    resetCheckoutError();
                    resetHoldState();
                  }}
                  className="flex h-11 w-full items-center justify-center rounded-full bg-nestly-primary text-xs font-bold text-[#17201c] transition hover:bg-nestly-amber"
                >
                  Try Another Hold
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
