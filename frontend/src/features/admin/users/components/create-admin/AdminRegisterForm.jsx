import { useState } from "react";
import AdminRegisterField from "./AdminRegiterField";

const initialForm = {
    name: "",
    email: "",
    phone: "",
    password: "",
};

export default function AdminRegisterForm({ onSubmit, loading }) {
    const [form, setForm] = useState(initialForm);

    const handleChange = (e) => {
        const { name, value } = e.target;

        setForm((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        onSubmit(form);
    };

    return (
        <div className="rounded-3xl border border-white/[0.06] bg-nestly-surface p-6 shadow-2xl shadow-black/20 sm:p-9">
            <div className="mb-8">
                <p className="text-[10px] font-semibold tracking-[0.22em] text-nestly-primary">
                    TEAM MANAGEMENT
                </p>

                <h3 className="mt-3 font-grotesk text-2xl font-semibold sm:text-3xl">
                    Register administrator
                </h3>

                <p className="mt-2 text-sm leading-6 text-nestly-muted">
                    Enter the administrator's details to create their account.
                </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
                <AdminRegisterField
                    label="Full name"
                    name="name"
                    placeholder="Enter full name"
                    autoComplete="name"
                    value={form.name}
                    onChange={handleChange}
                />

                <AdminRegisterField
                    label="Email address"
                    name="email"
                    type="email"
                    placeholder="admin@nestly.com"
                    autoComplete="email"
                    value={form.email}
                    onChange={handleChange}
                />

                <AdminRegisterField
                    label="Phone number"
                    name="phone"
                    type="tel"
                    placeholder="Enter 10-digit mobile number"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={handleChange}
                />

                <AdminRegisterField
                    label="Temporary password"
                    name="password"
                    type="password"
                    placeholder="Create a secure password"
                    autoComplete="new-password"
                    value={form.password}
                    onChange={handleChange}
                />

                <button
                    type="submit"
                    disabled={loading}
                    className="group flex w-full items-center justify-center gap-3 rounded-xl bg-nestly-primary px-5 py-4 text-sm font-semibold text-nestly-bg transition hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                    {loading ? "Creating account..." : "Create administrator"}

                    {!loading && (
                        <span className="transition-transform group-hover:translate-x-1">
                            →
                        </span>
                    )}
                </button>

                <p className="text-center text-xs leading-5 text-nestly-muted">
                    A verification email will be required before account access.
                </p>
            </form>
        </div>
    );
}