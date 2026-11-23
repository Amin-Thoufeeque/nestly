import { useState } from "react";
import { useNavigate } from "react-router-dom";

import BrandLogo from "../../shared/BrandLogo";
import { forgotPasswordApi } from "../api/authApi";

const ForgotPassword = () => {
    const navigate = useNavigate();

    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (loading) return;

        const normalizedEmail = email.trim().toLowerCase();

        if (!normalizedEmail) {
            setError("Please enter your email address.");
            return;
        }

        try {
            setLoading(true);
            setError("");

            await forgotPasswordApi(normalizedEmail);

            // Navigate to the reusable OTP verification page.
            navigate("/verify-email", {
                replace: true,
                state: {
                    email: normalizedEmail,
                    fromForgotPassword: true,
                    resendAvailableInSeconds: 60,
                },
            });
        } catch (err) {
            setError(
                err.response?.data?.error?.message ||
                err.response?.data?.detail ||
                "Unable to process your request. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    const handleBackToLogin = () => {
        navigate("/login");
    };

    return (
        <main className="relative flex min-h-[100dvh] items-center justify-center overflow-x-hidden bg-[#0a1513] px-4 py-5 font-['Plus_Jakarta_Sans'] sm:px-6 sm:py-10">

            {/* Background effects */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden">
                {/* Top ambient glow */}
                <div className="absolute -top-48 left-1/2 h-[450px] w-[700px] -translate-x-1/2 rounded-full border-[60px] border-[#d9e5e1]/[0.025] bg-[#d9e5e1]/[0.035] blur-3xl sm:-top-[380px] sm:h-[650px] sm:w-[1000px]" />

                {/* Left orange glow */}
                <div className="absolute left-[-15%] top-[25%] h-[300px] w-[300px] rounded-full bg-[#e08337]/[0.10] blur-[110px] sm:left-[15%] sm:h-[450px] sm:w-[450px] sm:blur-[150px]" />

                {/* Bottom orange glow */}
                <div className="absolute bottom-[-10%] right-[-15%] h-[300px] w-[300px] rounded-full bg-[#e08337]/[0.08] blur-[110px] sm:h-[400px] sm:w-[500px] sm:blur-[140px]" />

                {/* Dark overlay */}
                <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_10%,rgba(5,13,11,0.65)_100%)]" />
            </div>

            {/* Forgot password card */}
            <section className="relative z-10 my-auto w-full max-w-[410px] rounded-[28px] border border-white/[0.05] bg-[#192521]/95 px-5 py-7 shadow-[0_25px_80px_rgba(0,0,0,0.35)] sm:rounded-[42px] sm:px-9 sm:py-9">

                {/* Brand */}
                <div className="flex justify-center">
                    <BrandLogo />
                </div>

                {/* Secured session */}
                <div className="mt-6 flex justify-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#abcec6]/[0.08] px-3 py-1 text-[9px] font-semibold tracking-[0.08em] text-[#abcec6]">
                        <svg
                            viewBox="0 0 24 24"
                            className="h-3.5 w-3.5"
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
                        Forgot password?
                    </h1>

                    <p className="mx-auto mt-2 max-w-[300px] text-sm leading-relaxed text-[#c5b39a]">
                        Don't worry. Enter your email address and we'll help you reset your password.
                    </p>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="mt-7 space-y-5">

                    {/* Email input */}
                    <div>
                        <label
                            htmlFor="email"
                            className="mb-2 block text-[10px] font-bold uppercase tracking-[0.08em] text-[#c5b39a]"
                        >
                            Email address
                        </label>

                        <div className="relative">
                            {/* Email icon */}
                            <svg
                                viewBox="0 0 24 24"
                                className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-[#a28c7f]"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.7"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <rect x="3" y="5" width="18" height="14" rx="2" />
                                <path d="m3 7 9 6 9-6" />
                            </svg>

                            <input
                                id="email"
                                type="email"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    setError("");
                                }}
                                placeholder="you@example.com"
                                autoComplete="email"
                                required
                                className="min-h-[50px] w-full border border-white/[0.03] bg-[#081310] px-4 pl-12 text-sm text-[#d9e5e1] outline-none transition placeholder:text-[#66736e] focus:border-[#e08337]/50 focus:ring-1 focus:ring-[#e08337]/20"
                            />
                        </div>
                    </div>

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

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={loading || !email.trim()}
                        className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#e08337] px-4 text-sm font-semibold text-[#301400] transition hover:bg-[#ffb783] hover:shadow-[0_5px_25px_rgba(224,131,55,0.3)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {loading ? (
                            "Sending verification code..."
                        ) : (
                            <>
                                Send verification code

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

                {/* Back to login */}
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

export default ForgotPassword;