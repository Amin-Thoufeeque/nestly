import { useEffect, useRef, useState } from "react";
import {
  useLocation,
  Navigate,
  useNavigate,
} from "react-router-dom";

import {
  verifyEmailApi,
  resendOtpApi,
} from "../api/verifyEmailApi";

import { resendPasswordResetOtpApi, verifyPasswordResetOtpApi } from "../api/verifyEmailApi";

import VerificationHeader from "../components/VerificationHeader";
import OtpInput from "../components/OtpInput";
import ResendOtp from "../components/ResendOtp";

const EMPTY_OTP = ["", "", "", "", "", ""];

const VerifyEmail = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const verificationData = location.state || {};

  const email = verificationData.email;

  const fromRegistration = verificationData.fromRegistration;
  const fromLogin = verificationData.fromLogin;
  const fromForgotPassword = verificationData.fromForgotPassword;
  const fromAdminCreate = verificationData.fromAdminCreate;

  // Determine verification mode
  const isPasswordReset = Boolean(fromForgotPassword);

  const [otp, setOtp] = useState([...EMPTY_OTP]);

  const [countdown, setCountdown] = useState(
    verificationData.resendAvailableInSeconds ?? 60
  );

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const inputRefs = useRef([]);

  // Countdown
  useEffect(() => {
    if (countdown <= 0) return;

    const timer = setTimeout(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown]);

  // Verify OTP
  const handleVerify = async (e) => {
    e.preventDefault();

    const otpCode = otp.join("");

    if (otpCode.length !== 6) {
      setError("Please enter the complete verification code.");
      return;
    }

    if (loading) return;

    try {
      setLoading(true);
      setError("");
      setSuccess("");

      // Different API depending on the verification flow
      const data = isPasswordReset
        ? await verifyPasswordResetOtpApi(email, otpCode)
        : await verifyEmailApi(email, otpCode);

      // PASSWORD RESET FLOW
      if (isPasswordReset) {
        const resetToken = data.reset_token;

        if (!resetToken) {
          throw new Error("Reset token was not received.");
        }

        navigate("/reset-password", {
          replace: true,
          state: {
            resetToken,
            email,
            fromOtpVerification: true,
          },
        });

        return;
      }

      // REGISTRATION / LOGIN / ADMIN CREATE VERIFICATION FLOW
      setSuccess(data.message || "Email verified successfully.");

      if (fromAdminCreate) {
        navigate("/admin/users", {
          replace: true,
          state: {
            successMessage: "Admin email verified successfully.",
          },
        });
        return;
      }

      navigate("/login", {
        replace: true,
        state: {
          successMessage: "Your email has been verified. Please log in.",
        },
      });
    } catch (err) {
      const errorData = err.response?.data?.error;

      // Already verified (normal email verification only)
      if (errorData?.code === "ALREADY_VERIFIED") {
        if (fromAdminCreate) {
          navigate("/admin/users", {
            replace: true,
            state: {
              successMessage: "Admin email is already verified.",
            },
          });
          return;
        }

        navigate("/login", {
          replace: true,
          state: {
            successMessage: "Your email is already verified. Please log in.",
          },
        });

        return;
      }

      setError(
        errorData?.message ||
        err.response?.data?.detail ||
        err.message ||
        "Unable to verify the code. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // Resend OTP
  const handleResend = async () => {
    if (resending || countdown > 0) return;

    try {
      setResending(true);
      setError("");
      setSuccess("");

      // Different resend API depending on the flow
      const data = isPasswordReset
        ? await resendPasswordResetOtpApi(email)
        : await resendOtpApi(email);

      setCountdown(
        data.resend_available_in_seconds ?? 60
      );

      setOtp([...EMPTY_OTP]);

      setSuccess(
        data.message ||
        "A new verification code has been sent."
      );

      inputRefs.current[0]?.focus();
    } catch (err) {
      const errorData = err.response?.data?.error;

      setError(
        errorData?.message ||
        "Unable to resend the verification code."
      );

      if (errorData?.meta?.retry_after_seconds) {
        setCountdown(errorData.meta.retry_after_seconds);
      }
    } finally {
      setResending(false);
    }
  };

  // Return to login or admin users
  const handleBackToSignIn = () => {
    navigate(fromAdminCreate ? "/admin/users" : "/login", { replace: true });
  };

  // Protect page
  if (
    (!fromRegistration && !fromLogin && !fromForgotPassword && !fromAdminCreate) ||
    !email
  ) {
    return <Navigate to="/login" replace />;
  }

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-x-hidden bg-[#0a1513] px-4 py-5 font-['Plus_Jakarta_Sans'] sm:px-6 sm:py-10">

      {/* Background effects */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-48 left-1/2 h-[450px] w-[700px] -translate-x-1/2 rounded-full border-[60px] border-[#d9e5e1]/[0.025] bg-[#d9e5e1]/[0.035] blur-3xl sm:-top-[380px] sm:h-[650px] sm:w-[1000px]" />

        <div className="absolute left-[-15%] top-[25%] h-[300px] w-[300px] rounded-full bg-[#e08337]/[0.10] blur-[110px] sm:left-[15%] sm:h-[450px] sm:w-[450px] sm:blur-[150px]" />

        <div className="absolute bottom-[-10%] right-[-15%] h-[300px] w-[300px] rounded-full bg-[#e08337]/[0.08] blur-[110px] sm:h-[400px] sm:w-[500px] sm:blur-[140px]" />

        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_10%,rgba(5,13,11,0.65)_100%)]" />
      </div>

      {/* Verification card */}
      <section className="relative z-10 my-auto w-full max-w-[410px] rounded-[28px] border border-white/[0.05] bg-[#192521]/95 px-5 py-7 shadow-[0_25px_80px_rgba(0,0,0,0.35)] sm:rounded-[42px] sm:px-9 sm:py-9">

        {/* Header */}
        <VerificationHeader email={email} />

        {/* Password reset description */}
        {isPasswordReset && (
          <p className="mt-3 text-center text-xs leading-relaxed text-[#a28c7f]">
            Enter the 6-digit code sent to your email to reset your password.
          </p>
        )}

        <form onSubmit={handleVerify} className="mt-7 sm:mt-9">

          {/* OTP input */}
          <div className="mx-auto w-full max-w-[330px]">
            <OtpInput
              otp={otp}
              setOtp={setOtp}
              inputRefs={inputRefs}
              setError={setError}
            />
          </div>

          {/* Error */}
          {error && (
            <p
              role="alert"
              aria-live="polite"
              className="mt-4 rounded-lg bg-red-400/10 px-3 py-2.5 text-center text-xs leading-relaxed text-[#ffb4ab]"
            >
              {error}
            </p>
          )}

          {/* Success */}
          {success && (
            <p
              role="status"
              aria-live="polite"
              className="mt-4 rounded-lg bg-emerald-400/10 px-3 py-2.5 text-center text-xs leading-relaxed text-[#abcec6]"
            >
              {success}
            </p>
          )}

          {/* Resend */}
          <div className="mt-5">
            <ResendOtp
              countdown={countdown}
              onResend={handleResend}
              resending={resending}
            />
          </div>

          {/* Verify button */}
          <button
            type="submit"
            disabled={loading || otp.join("").length !== 6}
            className="mt-6 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#e08337] px-4 text-sm font-semibold text-[#301400] transition hover:bg-[#ffb783] hover:shadow-[0_5px_25px_rgba(224,131,55,0.3)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:mt-7"
          >
            {loading
              ? "Verifying..."
              : isPasswordReset
                ? "Verify & reset password"
                : "Verify & continue"}

            {!loading && <span className="text-lg">→</span>}
          </button>
        </form>

        {/* Back to login */}
        <div className="mt-5 text-center sm:mt-6">
          <button
            type="button"
            onClick={handleBackToSignIn}
            className="inline-flex min-h-[44px] items-center justify-center px-4 text-xs text-[#dac2b3] transition hover:text-white"
          >
            {fromAdminCreate ? "← Back to user management" : "← Back to sign in"}
          </button>
        </div>

        {/* Footer */}
        <div className="mt-7 flex items-center justify-center gap-2 border-t border-white/[0.05] pt-5 text-center text-[10px] leading-relaxed text-[#a28c7f] sm:mt-9 sm:pt-6">
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M12 3 19 6v5c0 5-3 8-7 10-4-2-7-5-7-10V6l7-3Z" />
            <path d="m9 12 2 2 4-4" />
          </svg>

          Protected by Nestly secure verification protocols
        </div>
      </section>
    </main>
  );
};

export default VerifyEmail;