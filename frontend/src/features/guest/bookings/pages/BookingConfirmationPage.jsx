import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  LoaderCircle,
  ShieldCheck,
  Users,
  XCircle,
} from "lucide-react";

import ConfirmationModal from "../../../shared/components/ConfirmationModal";
import { cancelBookingHoldApi } from "../api/bookingApi";
import { getBookingPaymentStatusApi } from "../../payments/api/paymentApi";

function formatInrFromPaise(paise) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(paise || 0) / 100);
}

function formatDateTime(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });
}

export default function BookingConfirmationPage() {
  const { bookingId } = useParams();

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState("");

  const loadBookingStatus = useCallback(async () => {
    const data = await getBookingPaymentStatusApi(bookingId);
    setDetails(data);
    setError("");
    return data;
  }, [bookingId]);

  useEffect(() => {
    let active = true;
    let pollTimer = null;
    let attempts = 0;

    const fetchAndPollIfPending = async () => {
      try {
        const data = await getBookingPaymentStatusApi(bookingId);
        if (!active) return;

        setDetails(data);
        setError("");
        setLoading(false);

        const isPendingConfirmation =
          data?.booking_status === "HOLD" &&
          (data?.payment_status === "AUTHORIZED" ||
            data?.payment_status === "CAPTURED");

        if (isPendingConfirmation && attempts < 15) {
          attempts += 1;
          pollTimer = window.setTimeout(fetchAndPollIfPending, 3000);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err?.response?.data?.error?.message ||
            "Unable to load booking confirmation details."
        );
        setLoading(false);
      }
    };

    fetchAndPollIfPending();

    return () => {
      active = false;
      if (pollTimer) {
        window.clearTimeout(pollTimer);
      }
    };
  }, [bookingId]);

  const handleConfirmCancel = async () => {
    if (cancelling) return;
    setCancelling(true);
    setCancelError("");

    try {
      await cancelBookingHoldApi(bookingId);
      await loadBookingStatus();
      setCancelModalOpen(false);
    } catch (err) {
      setCancelError(
        err?.response?.data?.error?.message ||
          "Unable to cancel booking right now."
      );
    } finally {
      setCancelling(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-2xl items-center justify-center px-5">
        <div className="flex items-center gap-3 text-sm text-nestly-muted">
          <LoaderCircle size={18} className="animate-spin text-nestly-amber" />
          <span>Verifying your booking status...</span>
        </div>
      </main>
    );
  }

  if (error || !details) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 text-center">
        <p className="text-base font-medium text-red-300">
          {error || "Booking not found."}
        </p>
        <Link
          to="/home"
          className="mt-5 rounded-full bg-[#e08337] px-6 py-2.5 text-xs font-bold text-[#17201c] transition hover:bg-[#ffb783]"
        >
          Back to Sanctuaries
        </Link>
      </main>
    );
  }

  const isConfirmed =
    details.booking_status === "CONFIRMED" ||
    details.booking_status === "COMPLETED";
  const isCancelled = details.booking_status === "CANCELLED";
  const isPendingCapture =
    details.booking_status === "HOLD" &&
    details.payment_status === "AUTHORIZED";

  return (
    <main className="mx-auto max-w-3xl px-5 py-12 text-nestly-text sm:px-8">
      <section className="rounded-[28px] border border-white/[0.08] bg-[#111d19] p-6 shadow-2xl sm:p-9">
        {/* Status Banner */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.07] pb-6">
          <div className="flex items-start gap-3.5">
            {isConfirmed ? (
              <div className="rounded-2xl bg-emerald-500/15 p-3 text-emerald-300">
                <CheckCircle2 size={24} />
              </div>
            ) : isCancelled ? (
              <div className="rounded-2xl bg-red-500/15 p-3 text-red-300">
                <XCircle size={24} />
              </div>
            ) : (
              <div className="rounded-2xl bg-amber-500/15 p-3 text-amber-300">
                <Clock size={24} />
              </div>
            )}

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-nestly-amber">
                Booking #{details.booking_id}
              </p>
              <h1 className="mt-1 font-grotesk text-2xl font-semibold text-[#e4ece8] sm:text-3xl">
                {isConfirmed
                  ? "Sanctuary Reservation Confirmed"
                  : isCancelled
                    ? "Reservation Cancelled"
                    : isPendingCapture
                      ? "Awaiting Payment Capture"
                      : `Reservation ${details.booking_status}`}
              </h1>
              <p className="mt-1 text-xs text-nestly-muted/75">
                {isConfirmed
                  ? `Confirmed on ${formatDateTime(details.confirmed_at)} IST`
                  : isCancelled
                    ? `Cancelled on ${formatDateTime(details.cancelled_at)} IST`
                    : "Your booking status reflects live backend payment verification."}
              </p>
            </div>
          </div>

          <span
            className={`rounded-full px-3.5 py-1.5 text-[11px] font-bold tracking-wider ${
              isConfirmed
                ? "bg-emerald-500/15 text-emerald-300"
                : isCancelled
                  ? "bg-red-500/15 text-red-300"
                  : "bg-amber-500/15 text-amber-200"
            }`}
          >
            {details.booking_status}
          </span>
        </div>

        {/* Stay & Payment Summary */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/[0.06] bg-[#0a1513] p-5">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-nestly-muted/60">
              Sanctuary
            </p>
            <Link
              to={`/properties/${details.property_id}`}
              className="mt-1.5 block font-grotesk text-lg font-medium text-nestly-text transition hover:text-nestly-amber"
            >
              {details.property_title}
            </Link>

            <div className="mt-4 space-y-2 text-xs text-nestly-muted/85">
              <div className="flex items-center gap-2">
                <CalendarDays size={14} className="text-nestly-amber" />
                <span>
                  {details.check_in_date} (10:00 AM IST) →{" "}
                  {details.check_out_date} ({details.nights} night
                  {details.nights === 1 ? "" : "s"})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Users size={14} className="text-nestly-amber" />
                <span>
                  {details.guest_count} Guest
                  {details.guest_count === 1 ? "" : "s"}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.06] bg-[#0a1513] p-5 text-xs">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-nestly-muted/60">
              Payment Summary
            </p>

            <div className="mt-3 space-y-2.5">
              <div className="flex justify-between">
                <span className="text-nestly-muted/70">Total Amount</span>
                <span className="font-grotesk text-base font-semibold text-nestly-amber">
                  {formatInrFromPaise(details.amount_paise)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-nestly-muted/70">Payment Status</span>
                <span className="font-semibold">
                  {details.payment_status || "UNPAID"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-nestly-muted/70">Verification</span>
                <span className="font-semibold">
                  {details.verification_status || "PENDING"}
                </span>
              </div>
              {details.razorpay_payment_id && (
                <div className="flex justify-between">
                  <span className="text-nestly-muted/70">Reference</span>
                  <span className="font-mono text-[11px]">
                    {details.razorpay_payment_id}
                  </span>
                </div>
              )}
              {details.refund_status && (
                <div className="flex justify-between border-t border-white/[0.07] pt-2">
                  <span className="text-nestly-muted/70">Refund Status</span>
                  <span className="font-semibold text-emerald-300">
                    {details.refund_status}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Refund / Cancellation Notice */}
        {isCancelled && (
          <div className="mt-6 rounded-2xl border border-white/[0.07] bg-[#0a1513] p-4 text-xs text-nestly-muted/85">
            {details.refund_eligible ? (
              <p>
                <strong className="text-emerald-300">
                  Full Refund Eligible:
                </strong>{" "}
                Your cancellation qualified under the 72-hour policy. Refund
                status:{" "}
                <span className="font-semibold text-nestly-text">
                  {details.refund_status || "PENDING"}
                </span>
                .
              </p>
            ) : (
              <p>
                <strong className="text-amber-300">Non-Refundable:</strong> This
                reservation was cancelled less than 72 hours before 10:00 AM IST
                on the check-in date.
              </p>
            )}
          </div>
        )}

        {details.booking_status === "CONFIRMED" && (
          <div className="mt-6 rounded-2xl border border-white/[0.06] bg-[#0a1513] p-4 text-xs text-nestly-muted/80">
            <div className="flex items-start gap-2.5">
              <ShieldCheck
                size={16}
                className="mt-0.5 shrink-0 text-nestly-amber"
              />
              <div>
                <p className="font-semibold text-nestly-text">
                  Cancellation & Refund Policy
                </p>
                <p className="mt-1 leading-5">
                  Cancel at least 72 hours before 10:00 AM IST on your check-in
                  date ({details.check_in_date}) for a 100% full refund.
                  Cancellations within 72 hours of check-in are non-refundable.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-6">
          <Link
            to="/home"
            className="rounded-full border border-white/15 px-5 py-2.5 text-xs font-semibold text-nestly-text transition hover:bg-white/10"
          >
            ← Explore More Sanctuaries
          </Link>

          {details.booking_status === "CONFIRMED" && (
            <button
              type="button"
              onClick={() => {
                setCancelError("");
                setCancelModalOpen(true);
              }}
              className="rounded-full border border-red-500/30 bg-red-500/10 px-5 py-2.5 text-xs font-semibold text-red-300 transition hover:bg-red-500/20"
            >
              Cancel Reservation
            </button>
          )}
        </div>
      </section>

      <ConfirmationModal
        open={cancelModalOpen}
        icon={AlertTriangle}
        title="Cancel Confirmed Reservation?"
        description={`Check-in is ${details.check_in_date} at 10:00 AM IST. Cancellations made at least 72 hours before check-in receive a full 100% refund; cancellations within 72 hours of check-in receive no refund.`}
        confirmLabel="Confirm Cancellation"
        loadingLabel="Cancelling..."
        loading={cancelling}
        error={cancelError}
        variant="danger"
        onConfirm={handleConfirmCancel}
        onClose={() => setCancelModalOpen(false)}
      />
    </main>
  );
}
