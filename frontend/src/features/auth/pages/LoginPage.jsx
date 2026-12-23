
import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useState,
  useSyncExternalStore,
} from "react";

import { Link, useNavigate } from "react-router-dom";

import BrandLogo from "../../shared/BrandLogo";
import RegisterInput from "../components/RegisterInput";
import PasswordField from "../components/PasswordField";
import FieldError from "../components/FieldError";

import { tokenManager } from "../../../services/tokenManager";
import { useUser } from "../../../app/provider/UserContext";
import { loginUser } from "../api/authApi";
import { resendOtpApi } from "../api/verifyEmailApi";
import { useGoogleAuth } from "../hooks/useGoogleAuth";

const HeroPanel = lazy(() => import("../components/LoginHeroPanel"));

const initialForm = {
  email: "",
  password: "",
};

const DESKTOP_QUERY = "(min-width: 1024px)";

const subscribeDesktop = (callback) => {
  const media = window.matchMedia(DESKTOP_QUERY);
  media.addEventListener("change", callback);

  return () => media.removeEventListener("change", callback);
};

const getDesktopSnapshot = () =>
  window.matchMedia(DESKTOP_QUERY).matches;

const getServerSnapshot = () => false;

function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    getServerSnapshot
  );
}

// Icons
const MailIcon = (
  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
    <rect
      x="3"
      y="5"
      width="18"
      height="14"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.6"
    />
    <path
      d="M4 7L12 13L20 7"
      stroke="currentColor"
      strokeWidth="1.6"
    />
  </svg>
);

const ArrowIcon = (
  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
    <path
      d="M5 12H19M12 5L19 12L12 19"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const SecurityIcon = (
  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
    <path
      d="M12 3L20 6V11C20 16 16.5 19.5 12 21C7.5 19.5 4 16 4 11V6L12 3Z"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M9 12L11 14L15 10"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

const GoogleButton = memo(function GoogleButton({ onClick, disabled, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-[54px] w-full items-center justify-center gap-3 rounded-full bg-[#172320] text-sm text-[#d9e5e1] transition hover:bg-[#202e29] disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span className="text-xl font-bold text-[#4285F4]">G</span>
      {loading ? "Signing in with Google..." : "Sign in with Google"}
    </button>
  );
});

const HeroFallback = (
  <section className="min-h-screen bg-[#0a1513]" />
);

export default function LoginPage() {
  const navigate = useNavigate();
  const { setUser, logout } = useUser();

  const [form, setForm] = useState(initialForm);

  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState("");

  const [verificationRequired, setVerificationRequired] =
    useState(false);

  const [verificationEmail, setVerificationEmail] =
    useState("");

  const { signInWithGoogle, googleLoading } = useGoogleAuth({
    onError: setFormError,
  });

  const isDesktop = useIsDesktop();

  // Handle input changes
  const handleChange = useCallback((e) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    setFieldErrors((prev) => ({
      ...prev,
      [name]: "",
    }));

    setFormError("");
    setVerificationRequired(false);
  }, []);

  // Handle login
  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

      if (submitting) return;

      setSubmitting(true);
      setFieldErrors({});
      setFormError("");
      setVerificationRequired(false);

      try {
        const data = await loginUser({
          email: form.email,
          password: form.password,
        });

        // Unverified email
        if (data.code === "EMAIL_NOT_VERIFIED") {
          setVerificationRequired(true);
          setVerificationEmail(form.email);
          return;
        }

        // Validate login response
        if (!data.tokens?.access || !data.tokens?.refresh) {
          throw new Error("Invalid authentication response.");
        }

        if (!data.user?.role) {
          throw new Error("User role is missing.");
        }

        // Save JWT tokens and user info in context
        tokenManager.setTokens(data.tokens);
        setUser(data.user);

        // Navigate based on user role
        switch (data.user.role) {
          case "ADMIN":
            navigate("/admin", { replace: true });
            break;

          case "OWNER":
            navigate("/owner/overview", { replace: true });
            break;

          case "GUEST":
            navigate("/home", { replace: true });
            break;

          default:
            logout();
            setFormError(
              "Your account has an invalid role. Please contact support."
            );
        }
      } catch (err) {
        const responseData = err.response?.data;
        const apiError = responseData?.error;

        const details = apiError?.details || responseData;

        const errors = {};

        // Email errors
        if (details?.email) {
          errors.email = Array.isArray(details.email)
            ? details.email[0]
            : details.email;
        }

        // Password errors
        if (details?.password) {
          errors.password = Array.isArray(details.password)
            ? details.password[0]
            : details.password;
        }

        // General validation errors
        if (details?.non_field_errors?.length) {
          errors.password = details.non_field_errors[0];
        }

        setFieldErrors(errors);

        // General errors
        if (Object.keys(errors).length === 0) {
          setFormError(
            apiError?.message ||
            responseData?.detail ||
            err.message ||
            "Unable to sign in. Please try again."
          );
        }
      } finally {
        setSubmitting(false);
      }
    },
    [form, submitting, navigate, setUser, logout]
  );

  // Send verification OTP
  const handleVerifyEmail = async () => {
    if (resending) return;

    try {
      setResending(true);
      setFormError("");

      await resendOtpApi(verificationEmail);

      navigate("/verify-email", {
        state: {
          email: verificationEmail,
          fromLogin: true,
        },
      });
    } catch (err) {
      const apiError = err.response?.data?.error;

      setFormError(
        apiError?.message ||
        "Unable to send verification code. Please try again."
      );
    } finally {
      setResending(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0a1513] text-[#d9e5e1] lg:grid lg:grid-cols-2">

      {/* Desktop hero */}
      {isDesktop && (
        <Suspense fallback={HeroFallback}>
          <HeroPanel />
        </Suspense>
      )}

      {/* Login section */}
      <section className="flex min-h-screen flex-col justify-between px-6 py-10 sm:px-12 lg:px-12 xl:px-16">

        {!isDesktop && (
          <div className="lg:hidden">
            <BrandLogo />
          </div>
        )}

        <div className="mx-auto flex w-full max-w-[450px] flex-1 flex-col justify-center py-12">

          {/* Heading */}
          <div className="mb-8">

            <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-[#18302a] px-3 py-1.5 text-[10px] font-bold tracking-[0.12em] text-[#a8c8bd]">
              {SecurityIcon}
              Secure Portal
            </span>

            <h2 className="text-3xl font-semibold tracking-tight text-[#e2ece7] sm:text-[38px]">
              Sign in to Nestly
            </h2>

            <p className="mt-2 text-sm text-[#dac2b3]">
              Enter your credentials to continue to your account.
            </p>

          </div>

          {/* Login form */}
          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Email */}
            <div>
              <RegisterInput
                label="EMAIL ADDRESS"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                placeholder="evelyn@domain.com"
                icon={MailIcon}
              />

              <FieldError message={fieldErrors.email} />
            </div>

            {/* Password */}
            <div>
              <PasswordField
                label="PASSWORD"
                name="password"
                value={form.password}
                onChange={handleChange}
              />

              <FieldError message={fieldErrors.password} />
            </div>

            {/* Forgot password */}
            <div className="flex justify-end pt-1">
              <Link
                to="/forgot-password"
                className="text-sm font-medium text-[#ffb783] hover:text-[#e08337]"
              >
                Forgot password?
              </Link>
            </div>

            {/* Email verification */}
            {verificationRequired && (
              <div
                role="alert"
                className="rounded-xl border border-[#e08337]/30 bg-[#e08337]/10 p-4"
              >
                <div className="flex items-start gap-3">

                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e08337]/15 text-[#ffb783]">
                    {MailIcon}
                  </div>

                  <div className="min-w-0 flex-1">

                    <h3 className="text-sm font-semibold text-[#ffb783]">
                      Email verification required
                    </h3>

                    <p className="mt-1 text-xs leading-relaxed text-[#dac2b3]">
                      Your email address hasn't been verified yet.
                      Verify your email to access your Nestly account.
                    </p>

                    <button
                      type="button"
                      onClick={handleVerifyEmail}
                      disabled={resending}
                      className="mt-3 text-sm font-semibold text-[#ffb783] transition hover:text-white disabled:opacity-50"
                    >
                      {resending
                        ? "Sending OTP..."
                        : "Verify Email →"}
                    </button>

                  </div>
                </div>
              </div>
            )}

            {/* General API error */}
            {formError && (
              <p
                role="alert"
                className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300"
              >
                {formError}
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={submitting}
              className="flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[#e08337] text-sm font-semibold text-[#301400] shadow-[0_5px_24px_rgba(224,131,55,0.18)] transition hover:bg-[#ffb783] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign in"}
              {!submitting && ArrowIcon}
            </button>

          </form>

          {/* Social login */}
          <div className="my-5 flex items-center gap-3">

            <div className="h-px flex-1 bg-white/[0.08]" />

            <span className="text-[10px] font-semibold tracking-wide text-[#8d8278]">
              OR CONTINUE WITH
            </span>

            <div className="h-px flex-1 bg-white/[0.08]" />

          </div>

          <GoogleButton
            onClick={() => signInWithGoogle()}
            disabled={submitting || googleLoading}
            loading={googleLoading}
          />

          {/* Security note */}
          <div className="mt-6 flex items-center justify-center gap-2 text-[10px] font-semibold tracking-wide text-[#8d8278]">
            <span className="text-[#a8c8bd]">{SecurityIcon}</span>
            END-TO-END ENCRYPTED ACCESS
          </div>

          {/* Register link */}
          <p className="mt-6 text-center text-sm text-[#dac2b3]">
            Don't have an account?{" "}
            <Link
              to="/register"
              className="font-semibold text-[#ffb783] hover:underline"
            >
              Sign up →
            </Link>
          </p>

        </div>

        {/* Footer */}
        <footer className="text-center text-xs text-[#a28c7f]">
          Need to change password?{" "}
          <Link
            to="/forgot-password"
            className="font-medium text-[#a8c8bd] underline underline-offset-4 hover:text-[#ffb783]"
          >
            Reset Password
          </Link>
        </footer>

      </section>
    </main>
  );
}
