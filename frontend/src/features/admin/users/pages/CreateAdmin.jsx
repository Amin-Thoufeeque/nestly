import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";

import { useUser } from "../../../../app/provider/UserContext";

import AdminRegisterHeader from "../components/create-admin/AdminRegisterHeader";
import AdminRegisterForm from "../components/create-admin/AdminRegisterForm";
import AdminRegisterIntro from "../components/create-admin/AdminRegisterIntro";

import { createAdminApi } from "../api/createAdmin";

export default function CreateAdminPage() {
    const { isSuperAdmin, loading: authLoading } = useUser();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const navigate = useNavigate();

    if (authLoading) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-nestly-bg text-sm text-nestly-text">
                Checking permissions...
            </main>
        );
    }

    if (!isSuperAdmin) {
        return <Navigate to="/admin/users" replace />;
    }

    const handleRegister = async (formData) => {
        setLoading(true);
        setError("");
        setSuccess("");

        try {
            const response = await createAdminApi(formData);

            setSuccess(
                response.message || "Administrator created. Please verify email OTP."
            );
            navigate("/verify-email", {
                state: {
                    email: response.user?.email || formData.email,
                    fromAdminCreate: true,
                    resendAvailableInSeconds:
                        response.resend_available_in_seconds ?? 60,
                },
            });

        } catch (err) {
            console.error("Admin creation failed:", err.response?.data);

            const responseData = err.response?.data;

            if (responseData && typeof responseData === "object") {
                const firstError = Object.values(responseData)
                    .flat()
                    .find((message) => typeof message === "string");

                setError(
                    firstError || JSON.stringify(responseData)
                );
            } else {
                setError("Unable to create administrator.");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="min-h-screen bg-nestly-bg text-nestly-text">
            <AdminRegisterHeader />

            <section className="mx-auto grid min-h-[calc(100vh-80px)] max-w-7xl items-center gap-12 px-6 py-12 lg:grid-cols-2 lg:px-12">
                <AdminRegisterIntro />

                <div className="w-full max-w-xl justify-self-center">
                    {error && (
                        <div
                            role="alert"
                            className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400"
                        >
                            {error}
                        </div>
                    )}

                    {success && (
                        <div
                            role="status"
                            className="mb-5 rounded-xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-400"
                        >
                            {success}
                        </div>
                    )}

                    <AdminRegisterForm
                        onSubmit={handleRegister}
                        loading={loading}
                    />
                </div>
            </section>
        </main>
    );
}