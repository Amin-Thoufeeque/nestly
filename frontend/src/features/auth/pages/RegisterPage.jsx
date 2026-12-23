
import {
  lazy,
  memo,
  Suspense,
  useCallback,
  useState,
  useSyncExternalStore,
} from "react";

import { Link, useNavigate } from "react-router-dom";
import axios from "axios";

import RegisterInput from "../components/RegisterInput";
import BrandLogo from "../../shared/BrandLogo";
import PasswordField from "../components/PasswordField";
import FieldError from "../components/FieldError";

import { registerUser } from "../api/authApi";
import { useGoogleAuth } from "../hooks/useGoogleAuth";
import { validateName, validateStrongPassword } from "../../shared/utils/validation";

const HeroPanel = lazy(() => import("../components/HeroPanel"));

const initialForm = {
  name: "",
  phone: "",
  email: "",
  password: "",
  confirmPassword: "",
  role: "GUEST",
  acceptedTerms: false,
};

/* ---------- Desktop media query ---------- */

const DESKTOP_QUERY = "(min-width: 1024px)";

const subscribeDesktop = (callback) => {
  const mql = window.matchMedia(DESKTOP_QUERY);
  mql.addEventListener("change", callback);

  return () => mql.removeEventListener("change", callback);
};

const getDesktopSnapshot = () =>
  window.matchMedia(DESKTOP_QUERY).matches;

const getDesktopServerSnapshot = () => false;

function useIsDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    getDesktopServerSnapshot
  );
}

/* ---------- Static pieces ---------- */

const ROLE_BASE =
  "flex h-10 flex-1 items-center justify-center gap-2 rounded-full text-xs font-medium transition";

const ROLE_ACTIVE = "bg-[#212c2a] text-[#ffb783] shadow-sm";
const ROLE_INACTIVE = "text-[#dac2b3] hover:text-white";

const BookIcon = (
  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
    <rect
      x="4"
      y="3"
      width="16"
      height="18"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M8 7H16M8 11H16M8 15H12"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

const KeyIcon = (
  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
    <circle
      cx="8"
      cy="15"
      r="4"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M11 12L19 4L22 7L19 10L17 8L15 10L17 12L14 15"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const CheckIcon = (
  <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4">
    <path
      d="M5 12L10 17L20 7"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const HeroFallback = (
  <section className="min-h-screen bg-[#0a1513]" />
);

/* ---------- Components ---------- */

const RoleSelector = memo(function RoleSelector({ role, onChange }) {
  return (
    <div className="flex rounded-full bg-[#06100e] p-1">
      <button
        type="button"
        onClick={() => onChange("GUEST")}
        className={`${ROLE_BASE} ${role === "GUEST" ? ROLE_ACTIVE : ROLE_INACTIVE
          }`}
      >
        {BookIcon}
        Book spaces
      </button>

      <button
        type="button"
        onClick={() => onChange("OWNER")}
        className={`${ROLE_BASE} ${role === "OWNER" ? ROLE_ACTIVE : ROLE_INACTIVE
          }`}
      >
        {KeyIcon}
        List my property
      </button>
    </div>
  );
});

const PhoneField = memo(function PhoneField({ value, onChange }) {
  return (
    <div className="min-w-0 space-y-2">
      <label
        htmlFor="register-phone"
        className="block text-[11px] font-semibold tracking-wide text-[#dac2b3]"
      >
        PHONE NUMBER
      </label>

      <div className="flex h-[52px] min-w-0 bg-[#06100e]">
        <span className="flex items-center border-r border-white/[0.05] px-3 text-xs text-[#dac2b3]">
          +91
        </span>

        <input
          id="register-phone"
          name="phone"
          type="tel"
          inputMode="numeric"
          maxLength={10}
          value={value}
          onChange={onChange}
          placeholder="98765 43210"
          className="min-w-0 w-full bg-transparent px-3 text-sm text-[#d9e5e1] outline-none placeholder:text-[#66594f] focus:ring-1 focus:ring-inset focus:ring-[#e08337]/50"
        />
      </div>
    </div>
  );
});

const TermsCheckbox = memo(function TermsCheckbox({
  checked,
  onChange,
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-[#dac2b3]">
      <input
        type="checkbox"
        name="acceptedTerms"
        checked={checked}
        onChange={onChange}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[#e08337]"
      />

      <span>
        I agree to the{" "}
        <a href="/terms" className="text-[#ffb783] hover:underline">
          Terms of Service
        </a>{" "}
        and{" "}
        <a href="/privacy" className="text-[#ffb783] hover:underline">
          Privacy Policy
        </a>
      </span>
    </label>
  );
});

const SocialSection = memo(function SocialSection({
  onGoogleClick,
  disabled,
  loading,
}) {
  return (
    <>
      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-white/[0.08]" />
        <span className="text-[11px] text-[#a28c7f]">
          or continue with
        </span>
        <div className="h-px flex-1 bg-white/[0.08]" />
      </div>

      <button
        type="button"
        onClick={onGoogleClick}
        disabled={disabled}
        className="flex h-[50px] w-full items-center justify-center gap-3 rounded-full bg-[#06100e] text-sm text-[#d9e5e1] transition hover:bg-[#212c2a] disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="text-lg font-bold text-[#4285F4]">G</span>
        {loading ? "Connecting with Google..." : "Continue with Google"}
      </button>

      <p className="mt-5 text-center text-xs text-[#dac2b3]">
        Already registered?{" "}
        <Link
          to="/login"
          className="font-semibold text-[#ffb783] hover:underline"
        >
          Sign in here
        </Link>
      </p>
    </>
  );
});

const PageFooter = memo(function PageFooter() {
  return (
    <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 px-2 text-[11px] text-[#a28c7f]">
      <span>© 2026 Nestly Platform Inc.</span>

      <div className="flex gap-4">
        <a href="/security" className="hover:text-[#ffb783]">
          Security
        </a>
        <span>•</span>
        <a href="/concierge" className="hover:text-[#ffb783]">
          Concierge
        </a>
      </div>
    </footer>
  );
});

/* ---------- Error helpers ---------- */

const getFirstError = (value) => {
  if (Array.isArray(value)) return value[0];
  return value;
};

const mapBackendErrors = (details = {}) => {
  const mapped = {};

  const supportedFields = [
    "name",
    "phone",
    "email",
    "password",
    "confirm_password",
    "role",
  ];

  supportedFields.forEach((field) => {
    if (details[field]) {
      mapped[field] = getFirstError(details[field]);
    }
  });

  return mapped;
};

/* ---------- Register Page ---------- */

export default function RegisterPage() {
  const navigate = useNavigate();

  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);

  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");

  const { signInWithGoogle, googleLoading } = useGoogleAuth({
    onError: setApiError,
  });

  const isDesktop = useIsDesktop();

  // Handle input changes and clear the relevant field error.
  const handleChange = useCallback((e) => {
    const { name, value, type, checked } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));

    const errorField =
      name === "confirmPassword" ? "confirm_password" : name;

    setErrors((prev) => {
      const updated = { ...prev };
      delete updated[errorField];

      // Changing password may resolve a confirm-password mismatch.
      if (name === "password") {
        delete updated.confirm_password;
      }

      return updated;
    });

    setApiError("");
  }, []);

  const handleRoleChange = useCallback((role) => {
    setForm((prev) => ({ ...prev, role }));

    setErrors((prev) => {
      const updated = { ...prev };
      delete updated.role;
      return updated;
    });

    setApiError("");
  }, []);

  // Handle registration.
  const handleSubmit = useCallback(
    async (e) => {
      e.preventDefault();

      if (submitting) return;

      setErrors({});
      setApiError("");

      // Client-side name and password validation.
      const validationErrors = {};
      const nameError = validateName(form.name);
      const passwordError = validateStrongPassword(form.password);

      if (nameError) {
        validationErrors.name = nameError;
      }

      if (passwordError) {
        validationErrors.password = passwordError;
      }

      if (form.password !== form.confirmPassword) {
        validationErrors.confirm_password = "Passwords do not match.";
      }

      if (Object.keys(validationErrors).length > 0) {
        setErrors(validationErrors);
        return;
      }

      // Client-side terms validation.
      if (!form.acceptedTerms) {
        setApiError(
          "Please accept the Terms of Service and Privacy Policy."
        );
        return;
      }

      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.replace(/\s/g, ""),
        password: form.password,
        confirm_password: form.confirmPassword,
        role: form.role,
      };

      setSubmitting(true);

      try {
        const response = await registerUser(payload);

        const email = response?.user?.email || payload.email;

        navigate("/verify-email", {
          replace: true,
          state: {
            email,
            fromRegistration: true,
            resendAvailableInSeconds: 60,
          },
        });
      } catch (error) {
        console.error("Registration error:", error);

        const responseData = error.response?.data;
        const backendError = responseData?.error;

        const details =
          backendError?.details || responseData?.details || {};

        if (axios.isAxiosError(error)) {
          const mappedErrors = mapBackendErrors(details);

          // Keep non-field errors separate from individual field errors.
          const nonFieldError = getFirstError(
            details.non_field_errors
          );

          setErrors(mappedErrors);

          setApiError(
            nonFieldError ||
            (Object.keys(mappedErrors).length === 0
              ? backendError?.message ||
              responseData?.detail ||
              "Unable to create your account. Please try again."
              : "")
          );
        } else {
          setApiError("Unable to connect to the server.");
        }
      } finally {
        setSubmitting(false);
      }
    },
    [form, navigate, submitting]
  );

  return (
    <main className="min-h-screen bg-[#0a1513] text-[#d9e5e1] lg:grid lg:grid-cols-[52%_48%]">
      {/* Left hero */}
      {isDesktop && (
        <Suspense fallback={HeroFallback}>
          <HeroPanel />
        </Suspense>
      )}

      {/* Registration section */}
      <section className="flex min-h-screen items-center justify-center px-5 py-8 sm:px-10 lg:px-8 xl:px-12">
        <div className="w-full max-w-[464px]">
          {!isDesktop && (
            <div className="mb-8">
              <BrandLogo />
            </div>
          )}

          <div className="rounded-[32px] bg-[#131e1c] p-6 sm:p-9">
            <div className="mb-5">
              <h2 className="text-[30px] font-semibold leading-tight tracking-[-0.035em] text-[#f5f8f7] sm:text-[36px]">
                Create your account
              </h2>

              <p className="mt-2 text-sm text-[#dac2b3]">
                Join Nestly to book a space or list your property.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <RoleSelector
                role={form.role}
                onChange={handleRoleChange}
              />

              <FieldError errors={errors} name="role" />

              {/* Name and phone */}
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <RegisterInput
                    label="FULL NAME"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Evelyn Vane"
                  />

                  <FieldError errors={errors} name="name" />
                </div>

                <div className="min-w-0">
                  <PhoneField
                    value={form.phone}
                    onChange={handleChange}
                  />

                  <FieldError errors={errors} name="phone" />
                </div>
              </div>

              {/* Email */}
              <div>
                <RegisterInput
                  label="EMAIL ADDRESS"
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="evelyn@domain.com"
                />

                <FieldError errors={errors} name="email" />
              </div>

              {/* Password fields */}
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <PasswordField
                    label="PASSWORD"
                    name="password"
                    value={form.password}
                    onChange={handleChange}
                  />

                  <FieldError errors={errors} name="password" />
                </div>

                <div className="min-w-0">
                  <PasswordField
                    label="CONFIRM"
                    name="confirmPassword"
                    value={form.confirmPassword}
                    onChange={handleChange}
                  />

                  <FieldError
                    errors={errors}
                    name="confirm_password"
                  />
                </div>
              </div>

              {/* Terms */}
              <div>
                <TermsCheckbox
                  checked={form.acceptedTerms}
                  onChange={handleChange}
                />
              </div>

              {/* General API error */}
              {apiError && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-500/10 p-3 text-sm text-red-400"
                >
                  {apiError}
                </p>
              )}

              {/* Submit */}
              <button
                type="submit"
                disabled={submitting}
                className="flex h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[#e08337] text-sm font-semibold text-[#301400] shadow-[0_4px_20px_rgba(224,131,55,0.22)] transition hover:bg-[#ffb783] hover:shadow-[0_4px_24px_rgba(224,131,55,0.35)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? "Creating account..." : "Create account"}
                {!submitting && CheckIcon}
              </button>
            </form>

            <SocialSection
              onGoogleClick={() => signInWithGoogle({ role: form.role })}
              disabled={submitting || googleLoading}
              loading={googleLoading}
            />
          </div>

          <PageFooter />
        </div>
      </section>
    </main>
  );
}
