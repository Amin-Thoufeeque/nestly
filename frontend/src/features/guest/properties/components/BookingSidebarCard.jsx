import { useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";

import { getBookingHoldApi } from "../../bookings/api/bookingApi";
import { useBookingHold } from "../../bookings/hooks/useBookingHold";
import { getBookingPaymentStatusApi } from "../../payments/api/paymentApi";
import { useRazorpayCheckout } from "../../payments/hooks/useRazorpayCheckout";

function formatInrFromPaise(paise) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(paise || 0) / 100);
}

function formatCountdown(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function BookingSidebarCard({
  property,
  checkInDate,
  checkOutDate,
  guestCount,
  policyAccepted,
  onChangeCheckIn,
  onChangeCheckOut,
  onChangeGuestCount,
  onChangePolicyAccepted,
  onHoldChanged,
}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const holdIdParam = searchParams.get("hold");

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
    hydrateHold,
  } = useBookingHold();

  const {
    isBusy: paymentBusy,
    paymentError,
    statusMessage,
    initiatePayment,
    pollPaymentOutcome,
    resetCheckoutError,
  } = useRazorpayCheckout({
    onConfirmed: () => {
      onHoldChanged?.();
    },
    onHoldExpired: () => {
      refreshHold();
      onHoldChanged?.();
    },
  });

  // Recover active hold or pending payment verification across browser refresh via URL `?hold=<id>`
  useEffect(() => {
    if (!holdIdParam || hold?.id) return undefined;
    const numericId = Number(holdIdParam);
    if (!Number.isInteger(numericId) || numericId <= 0) return undefined;

    let active = true;

    Promise.all([
      getBookingHoldApi(numericId),
      getBookingPaymentStatusApi(numericId).catch(() => null),
    ])
      .then(([holdRes, paymentRes]) => {
        if (!active) return;
        const booking = holdRes?.booking;
        if (!booking || booking.property_id !== property.id) {
          return;
        }

        if (
          booking.status === "CONFIRMED" ||
          paymentRes?.booking_status === "CONFIRMED"
        ) {
          navigate(`/bookings/${booking.id}/confirmation`, { replace: true });
          return;
        }

        if (booking.status === "HOLD") {
          hydrateHold(booking);
          if (
            paymentRes?.payment_status === "AUTHORIZED" ||
            paymentRes?.payment_status === "CAPTURED"
          ) {
            pollPaymentOutcome(booking.id);
          }
        }
      })
      .catch(() => {
        // Ignore invalid/expired hold query param
      });

    return () => {
      active = false;
    };
  }, [
    hold?.id,
    holdIdParam,
    hydrateHold,
    navigate,
    pollPaymentOutcome,
    property.id,
  ]);

  const nights =
    checkInDate && checkOutDate && checkOutDate > checkInDate
      ? Math.round(
          (Date.parse(checkOutDate) - Date.parse(checkInDate)) / 86400000
        )
      : 0;

  const nightlyPaise = property.price_per_night_paise || 0;
  const estimatedTotalPaise = nights * nightlyPaise;

  const handleBookNow = async (e) => {
    e.preventDefault();
    if (!checkInDate || !checkOutDate || nights <= 0) return;

    resetCheckoutError();
    const booking = await startHold({
      propertyId: property.id,
      checkInDate,
      checkOutDate,
      guestCount: Number(guestCount),
      cancellationPolicyAccepted: policyAccepted,
    });
    if (booking) {
      setSearchParams({ hold: String(booking.id) }, { replace: true });
      onHoldChanged?.();
    }
  };

  const handlePayClick = () => {
    if (!hold?.id) return;
    initiatePayment({
      bookingId: hold.id,
      propertyTitle: property.title,
      policyAccepted,
      isHoldExpired: isExpired,
    });
  };

  return (
    <aside className="rounded-[24px] border border-white/[0.08] bg-[#111d19] p-6 shadow-2xl shadow-black/30 lg:sticky lg:top-8">
      {/* Header price + rating */}
      <div className="flex items-baseline justify-between gap-3 border-b border-white/[0.07] pb-4">
        <div>
          <span className="font-grotesk text-2xl font-semibold text-nestly-text">
            {formatInrFromPaise(nightlyPaise)}
          </span>
          <span className="ml-1 text-xs text-nestly-muted/70">/ night</span>
        </div>

        <span className="text-xs text-nestly-amber">
          ★{" "}
          {property.avg_rating
            ? Number(property.avg_rating).toFixed(2)
            : "New"}
          {property.review_count > 0 && (
            <span className="ml-1 text-nestly-muted/60">
              ({property.review_count} reviews)
            </span>
          )}
        </span>
      </div>

      {!hold ? (
        <form onSubmit={handleBookNow} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <label className="rounded-xl border border-white/[0.08] bg-[#0a1513] px-3 py-2.5">
              <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-nestly-muted/60">
                Check-in
              </span>
              <input
                type="date"
                value={checkInDate}
                onChange={(e) => onChangeCheckIn(e.target.value)}
                required
                className="mt-1 w-full bg-transparent text-xs text-nestly-text outline-none"
              />
            </label>

            <label className="rounded-xl border border-white/[0.08] bg-[#0a1513] px-3 py-2.5">
              <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-nestly-muted/60">
                Check-out
              </span>
              <input
                type="date"
                value={checkOutDate}
                onChange={(e) => onChangeCheckOut(e.target.value)}
                required
                className="mt-1 w-full bg-transparent text-xs text-nestly-text outline-none"
              />
            </label>
          </div>

          <label className="block rounded-xl border border-white/[0.08] bg-[#0a1513] px-3 py-2.5">
            <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-nestly-muted/60">
              Guests (max {property.max_guests})
            </span>
            <select
              value={guestCount}
              onChange={(e) => onChangeGuestCount(Number(e.target.value))}
              className="mt-1 w-full bg-transparent text-xs text-nestly-text outline-none"
            >
              {Array.from(
                { length: property.max_guests || 1 },
                (_, i) => i + 1
              ).map((count) => (
                <option
                  key={count}
                  value={count}
                  className="bg-[#0a1513] text-nestly-text"
                >
                  {count} Guest{count === 1 ? "" : "s"}
                </option>
              ))}
            </select>
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-nestly-muted/80">
            <input
              type="checkbox"
              checked={policyAccepted}
              onChange={(e) => onChangePolicyAccepted(e.target.checked)}
              className="h-4 w-4 accent-[#e08337]"
            />
            Accept Nestly cancellation policy (full refund ≥ 72h before 10 AM IST check-in)
          </label>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300"
            >
              <p>{error}</p>
              {error.toLowerCase().includes("sign in") && (
                <Link
                  to="/login"
                  className="mt-1.5 inline-block font-semibold text-nestly-amber underline"
                >
                  Sign in to continue →
                </Link>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={creating || nights <= 0}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#e08337] text-xs font-bold text-[#17201c] shadow-[0_6px_24px_rgba(224,131,55,0.25)] transition hover:bg-[#ffb783] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creating ? "Locking Dates..." : "Book Now"}
            {!creating && <ArrowRight size={14} />}
          </button>

          <p className="text-center text-[11px] text-nestly-muted/60">
            Locks dates for 15 minutes while you complete checkout
          </p>

          {nights > 0 && (
            <div className="space-y-2 border-t border-white/[0.07] pt-4 text-xs">
              <div className="flex justify-between text-nestly-muted/80">
                <span>
                  {formatInrFromPaise(nightlyPaise)} × {nights} night
                  {nights === 1 ? "" : "s"}
                </span>
                <span>{formatInrFromPaise(estimatedTotalPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-white/[0.07] pt-3 font-grotesk text-sm font-semibold text-nestly-text">
                <span>Total due</span>
                <span className="text-nestly-amber">
                  {formatInrFromPaise(estimatedTotalPaise)}
                </span>
              </div>
            </div>
          )}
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
            <div className="flex items-center gap-2 text-xs font-semibold">
              {isExpired || isExpiringSoon ? (
                <AlertTriangle size={15} />
              ) : (
                <Clock size={15} />
              )}
              <span>
                {isExpired
                  ? "Hold expired"
                  : isExpiringSoon
                    ? "Expiring soon"
                    : "Dates locked for you"}
              </span>
            </div>
            <span className="font-mono text-base font-bold">
              {formatCountdown(remainingSeconds)}
            </span>
          </div>

          <div className="space-y-2 rounded-2xl border border-white/[0.07] bg-[#0a1513] p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-nestly-muted/70">Booking ID</span>
              <span className="font-semibold">#{hold.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-nestly-muted/70">Dates</span>
              <span>
                {hold.check_in_date} → {hold.check_out_date}
              </span>
            </div>
            <div className="flex justify-between border-t border-white/[0.07] pt-2">
              <span className="text-nestly-muted/70">Total</span>
              <span className="font-semibold text-nestly-amber">
                {formatInrFromPaise(hold.total_amount_paise)}
              </span>
            </div>
          </div>

          {!isExpired && hold.status === "HOLD" && (
            <label className="flex cursor-pointer items-start gap-2 text-[11px] leading-4 text-nestly-muted/85">
              <input
                type="checkbox"
                checked={policyAccepted}
                disabled={paymentBusy}
                onChange={(e) => {
                  resetCheckoutError();
                  onChangePolicyAccepted(e.target.checked);
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#e08337]"
              />
              <span>
                I accept the cancellation policy (100% refund up to 72 hours before 10:00 AM IST check-in; non-refundable thereafter).
              </span>
            </label>
          )}

          {statusMessage && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-nestly-amber/30 bg-nestly-amber/10 p-3 text-xs text-nestly-amber"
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
              Your 15-minute hold expired. Start a new hold to re-check
              availability.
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

          <div className="flex gap-2.5">
            {!isExpired && hold.status === "HOLD" ? (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    resetCheckoutError();
                    const cancelled = await cancelHold();
                    if (cancelled) {
                      setSearchParams({}, { replace: true });
                      onHoldChanged?.();
                    }
                  }}
                  disabled={cancelling || paymentBusy}
                  className="flex h-11 flex-1 items-center justify-center rounded-full border border-white/15 text-xs font-semibold text-nestly-text transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cancelling ? "Cancelling..." : "Cancel Hold"}
                </button>
                <button
                  type="button"
                  onClick={handlePayClick}
                  disabled={paymentBusy || cancelling}
                  className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#e08337] text-xs font-bold text-[#17201c] shadow-[0_4px_18px_rgba(224,131,55,0.25)] transition hover:bg-[#ffb783] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {paymentBusy ? (
                    <>
                      <LoaderCircle size={14} className="animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <ShieldCheck size={14} />
                      Pay {formatInrFromPaise(hold.total_amount_paise)}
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
                  setSearchParams({}, { replace: true });
                }}
                className="flex h-11 w-full items-center justify-center rounded-full bg-[#e08337] text-xs font-bold text-[#17201c] transition hover:bg-[#ffb783]"
              >
                Select Dates Again
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-white/[0.06] pt-4 text-[10px] font-semibold uppercase tracking-[0.12em] text-nestly-muted/55">
        <ShieldCheck size={13} className="text-nestly-amber" />
        Nestly 100% Architectural Sanctuary Guarantee
      </div>
    </aside>
  );
}
