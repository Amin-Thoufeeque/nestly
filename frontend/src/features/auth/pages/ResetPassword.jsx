import { useState } from "react";
import {
    Navigate,
    useLocation,
    useNavigate,
} from "react-router-dom";

import BrandLogo from "../../shared/BrandLogo";
import { resetPasswordApi } from "../api/authApi";
import { validateStrongPassword } from "../../shared/utils/validation";

// Password field with show/hide toggle
const PasswordField = ({
    label,
    value,
    onChange,
    placeholder,
    visible,
    onToggleVisibility,
}) => {
    return (
        <div>
            <label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.08em] text-[#c5b39a]">
                {label}
            </label>

            <div className="relative">
                <input
                    type={visible ? "text" : "password"}
                    value={value}
                    onChange={onChange}
                    placeholder={placeholder}
                    autoComplete="new-password"
                    className="min-h-[50px] w-full border border-white/[0.03] bg-[#081310] px-4 pr-12 text-sm text-[#d9e5e1] outline-none transition placeholder:text-[#66736e] focus:border-[#e08337]/50 focus:ring-1 focus:ring-[#e08337]/20"
                />

                <button
                    type="button"
                    onClick={onToggleVisibility}
                    aria-label={visible ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#c5b39a] transition hover:text-[#ffb783]"
                >
                    {visible ? (
                        // Eye closed
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            className="h-5 w-5"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <path d="M3 3L21 21" />
                            <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
                            <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5.5 0 9 7 9 7a15.5 15.5 0 0 1-3.1 4.1" />
                            <path d="M6.2 6.2C3.8 7.8 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 3.1-.5" />
                        </svg>
                    ) : (
                        // Eye open
                        <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            className="h-5 w-5"
                            stroke="currentColor"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                            <circle cx="12" cy="12" r="3" />
                        </svg>
                    )}
                </button>
            </div>
        </div>
    );
};

const ResetPassword = () => {
    const location = useLocation();
    const navigate = useNavigate();

    const resetToken = location.state?.resetToken;
    const fromOtpVerification = location.state?.fromOtpVerification;

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // Submit new password
    const handleSubmit = async (e) => {
        e.preventDefault();

        if (loading) return;

        setError("");
        setSuccess("");

        // Client-side validation
        if (!password || !confirmPassword) {
            setError("Please fill in both password fields.");
            return;
        }

        const passwordError = validateStrongPassword(password);
        if (passwordError) {
            setError(passwordError);
            return;
        }

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        try {
            setLoading(true);

            const data = await resetPasswordApi(
                resetToken,
                password,
                confirmPassword
            );

            setSuccess(data.message || "Password reset successfully.");

            // Redirect after successful password reset
            navigate("/login", {
                replace: true,
                state: {
                    successMessage: "Your password has been reset successfully. Please sign in.",
                },
            });
        } catch (err) {
            const errorData = err.response?.data?.error;

            setError(
                errorData?.message ||
                err.response?.data?.detail ||
                "Unable to reset your password. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    // Prevent direct access without a reset token
    if (!resetToken || !fromOtpVerification) {
        return <Navigate to="/login" replace />;
    }

    // Return to login
    const handleBackToLogin = () => {
        navigate("/login", { replace: true });
    };

    return (
        <main className="relative flex min-h-[100dvh] items-center justify-center overflow-x-hidden bg-[#0a1513] px-4 py-5 font-['Plus_Jakarta_Sans'] sm:px-6 sm:py-10">

            {/* Background effects */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
                <div className="absolute -top-48 left-1/2 h-[450px] w-[700px] -translate-x-1/2 rounded-full border-[60px] border-[#d9e5e1]/[0.025] bg-[#d9e5e1]/[0.035] blur-3xl sm:-top-[380px] sm:h-[650px] sm:w-[1000px]" />

                <div className="absolute left-[-15%] top-[25%] h-[300px] w-[300px] rounded-full bg-[#e08337]/[0.10] blur-[110px] sm:left-[15%] sm:h-[450px] sm:w-[450px] sm:blur-[150px]" />

                <div className="absolute bottom-[-10%] right-[-15%] h-[300px] w-[300px] rounded-full bg-[#e08337]/[0.08] blur-[110px] sm:h-[400px] sm:w-[500px] sm:blur-[140px]" />

                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_10%,rgba(5,13,11,0.65)_100%)]" />
            </div>

            {/* Reset password card */}
            <section className="relative z-10 my-auto w-full max-w-[410px] rounded-[28px] border border-white/[0.05] bg-[#192521]/95 px-5 py-7 shadow-[0_25px_80px_rgba(0,0,0,0.35)] sm:rounded-[42px] sm:px-9 sm:py-9">

                {/* Brand logo */}
                <div className="flex justify-center">
                    <BrandLogo />
                </div>

                {/* Secured session */}
                <div className="mt-6 flex justify-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#abcec6]/[0.08] px-3 py-1 text-[9px] font-semibold tracking-[0.08em] text-[#abcec6]">
                        <svg
                            viewBox="0 0 24 24"
                            className="h-3 w-3"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            <path d="M12 3a9 9 0 1 0 9 9" />
                            <path d="M12 7v5l3 2" />
                            <path d="M16 3h5v5" />
                        </svg>

                        SECURED SESSION
                    </span>
                </div>

                {/* Heading */}
                <div className="mt-5 text-center">
                    <h1 className="text-xl font-medium tracking-tight text-[#d9e5e1] sm:text-2xl">
                        Set new password
                    </h1>

                    <p className="mx-auto mt-2 max-w-[300px] text-sm leading-relaxed text-[#c5b39a]">
                        Your new password must be different from previous passwords used.
                    </p>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="mt-7 space-y-5">

                    {/* New password */}
                    <PasswordField
                        label="New password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your new password"
                        visible={showPassword}
                        onToggleVisibility={() =>
                            setShowPassword((prev) => !prev)
                        }
                    />

                    {/* Confirm password */}
                    <PasswordField
                        label="Confirm password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Confirm your new password"
                        visible={showConfirmPassword}
                        onToggleVisibility={() =>
                            setShowConfirmPassword((prev) => !prev)
                        }
                    />

                    {/* Error */}
                    {error && (
                        <p
                            role="alert"
                            aria-live="polite"
                            className="rounded-lg bg-red-400/10 px-3 py-2.5 text-center text-xs leading-relaxed text-[#ffb4ab]"
                        >
                            {error}
                        </p>
                    )}

                    {/* Success */}
                    {success && (
                        <p
                            role="status"
                            aria-live="polite"
                            className="rounded-lg bg-emerald-400/10 px-3 py-2.5 text-center text-xs leading-relaxed text-[#abcec6]"
                        >
                            {success}
                        </p>
                    )}

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={loading}
                        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#e08337] px-4 text-sm font-semibold text-[#301400] transition hover:bg-[#ffb783] hover:shadow-[0_5px_25px_rgba(224,131,55,0.3)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {loading ? (
                            "Updating password..."
                        ) : (
                            <>
                                Update password

                                <svg
                                    viewBox="0 0 24 24"
                                    className="h-5 w-5"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <path d="M5 12h14" />
                                    <path d="m13 6 6 6-6 6" />
                                </svg>
                            </>
                        )}
                    </button>
                </form>

                {/* Return to sign in */}
                <div className="mt-5 text-center sm:mt-6">
                    <button
                        type="button"
                        onClick={handleBackToLogin}
                        className="inline-flex min-h-[44px] items-center justify-center px-4 text-xs text-[#dac2b3] transition hover:text-white"
                    >
                        ← Return to sign in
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

export default ResetPassword;