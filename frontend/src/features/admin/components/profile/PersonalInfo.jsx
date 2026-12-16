
import { useState, useEffect } from "react";
import { UserRound, Mail, Phone, Shield, Pencil, X, Check } from "lucide-react";
import { updateAdminProfileApi } from "../../profile/api/AdminProfileApi";
import { validateName } from "../../../shared/utils/validation";
import ProfileCard from "./ProfileCard";
import SectionHeader from "./SectionHeader";




function InfoField({ icon: Icon, label, value }) {
    return (
        <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-nestly-muted">
                {label}
            </label>

            <div className="mt-3 flex items-center gap-3">
                <Icon size={17} className="shrink-0 text-nestly-primary" />

                <span className="break-all text-sm text-nestly-text">
                    {value || "Not provided"}
                </span>
            </div>
        </div>
    );
}

export default function PersonalInformation({ profile, onProfileUpdated }) {
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({
        name: "",
        phone: "",
    });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {
        setFormData({
            name: profile?.name || profile?.full_name || "",
            phone: profile?.phone || "",
        });
    }, [profile]);

    const handleChange = (e) => {
        setFormData((prev) => ({
            ...prev,
            [e.target.name]: e.target.value,
        }));
    };

    const handleCancel = () => {
        setFormData({
            name: profile?.name || profile?.full_name || "",
            phone: profile?.phone || "",
        });

        setError("");
        setSuccess("");
        setIsEditing(false);
    };

    const handleSave = async () => {
        setError("");
        setSuccess("");

        const name = formData.name.trim();
        const phone = formData.phone.trim();

        const nameError = validateName(name);
        if (nameError) {
            setError(nameError);
            return;
        }

        if (!/^[6-9]\d{9}$/.test(phone)) {
            setError("Enter a valid 10-digit Indian phone number.");
            return;
        }

        try {
            setSaving(true);

            const updatedProfile = await updateAdminProfileApi({
                name,
                phone,
            });

            onProfileUpdated(updatedProfile);

            setSuccess("Profile updated successfully.");
            setIsEditing(false);
        } catch (err) {
            const data = err.response?.data;

            setError(
                data?.detail ||
                data?.phone?.[0] ||
                data?.name?.[0] ||
                "Unable to update profile."
            );
        } finally {
            setSaving(false);
        }
    };

    const inputClass =
        "mt-2 w-full rounded-xl border border-white/10 bg-nestly-bg px-4 py-3 text-sm text-nestly-text outline-none transition focus:border-nestly-primary";

    return (
        <ProfileCard>
            <div className="mb-6 flex items-start justify-between gap-4">
                <SectionHeader
                    icon={UserRound}
                    title="Personal Information"
                    description="Your administrator account information and contact details."
                />

                {!isEditing && (
                    <button
                        onClick={() => {
                            setError("");
                            setSuccess("");
                            setIsEditing(true);
                        }}
                        className="flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-nestly-amber transition hover:bg-nestly-green"
                    >
                        <Pencil size={15} />
                        Edit
                    </button>
                )}
            </div>

            {isEditing ? (
                <div className="grid gap-6 sm:grid-cols-2">
                    <div>
                        <label className="text-xs font-semibold uppercase tracking-wider text-nestly-muted">
                            Full Name
                        </label>

                        <input
                            name="name"
                            value={formData.name}
                            onChange={handleChange}
                            className={inputClass}
                            placeholder="Enter full name"
                        />
                    </div>

                    <div>
                        <label className="text-xs font-semibold uppercase tracking-wider text-nestly-muted">
                            Phone Number
                        </label>

                        <input
                            name="phone"
                            value={formData.phone}
                            onChange={handleChange}
                            maxLength={10}
                            inputMode="numeric"
                            className={inputClass}
                            placeholder="10-digit phone number"
                        />
                    </div>

                    <InfoField
                        icon={Mail}
                        label="Email Address"
                        value={profile?.email}
                    />

                    <InfoField
                        icon={Shield}
                        label="Account Role"
                        value={profile?.role}
                    />

                    <div className="sm:col-span-2">
                        {error && (
                            <p className="mb-3 text-sm text-red-400">
                                {error}
                            </p>
                        )}

                        <div className="flex flex-wrap gap-3">
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className="flex items-center gap-2 rounded-xl bg-nestly-primary px-5 py-2.5 text-sm font-semibold text-nestly-bg transition hover:bg-nestly-amber disabled:opacity-50"
                            >
                                <Check size={16} />
                                {saving ? "Saving..." : "Save Changes"}
                            </button>

                            <button
                                onClick={handleCancel}
                                disabled={saving}
                                className="flex items-center gap-2 rounded-xl border border-white/10 px-5 py-2.5 text-sm text-nestly-text transition hover:bg-nestly-green"
                            >
                                <X size={16} />
                                Cancel
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                <>
                    <div className="grid gap-8 sm:grid-cols-2">
                        <InfoField
                            icon={UserRound}
                            label="Full Name"
                            value={profile?.name || profile?.full_name}
                        />

                        <InfoField
                            icon={Mail}
                            label="Email Address"
                            value={profile?.email}
                        />

                        <InfoField
                            icon={Phone}
                            label="Phone Number"
                            value={profile?.phone}
                        />

                        <InfoField
                            icon={Shield}
                            label="Account Role"
                            value={profile?.role}
                        />
                    </div>

                    {success && (
                        <p className="mt-5 text-sm text-emerald-400">
                            {success}
                        </p>
                    )}
                </>
            )}
        </ProfileCard>
    );
}
