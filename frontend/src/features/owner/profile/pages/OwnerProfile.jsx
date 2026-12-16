
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    UserRound,
    Camera,
    Mail,
    Phone,
    ShieldCheck,
    Building2,
    CalendarDays,
    Wallet,
    ArrowUpRight,
    ChevronRight,
    LockKeyhole,
    Bell,
    LogOut,
    Landmark,
    BadgeCheck,
    CircleHelp,
    Save,
    X,
    Home,
    LoaderCircle,
    CheckCircle2,
    KeyRound,
} from "lucide-react";

import { useUser } from "../../../../app/provider/UserContext";
import { forgotPasswordApi } from "../../../auth/api/authApi";
import ConfirmationModal from "../../../shared/components/ConfirmationModal";
import { validateName } from "../../../shared/utils/validation";
import {
    getOwnerProfileApi,
    updateOwnerProfileApi,
    updateOwnerProfilePictureApi,
    getOwnerBankDetailsApi,
    updateOwnerBankDetailsApi,
} from "../api/ownerProfileApi";

// Adjust the import path if this page is located in a different directory.

// --------------------------------------------------
// Helpers
// --------------------------------------------------

const getErrorMessage = (error, fallback) => {
    const responseData = error?.response?.data;

    return (
        responseData?.error?.message ||
        responseData?.message ||
        responseData?.detail ||
        fallback
    );
};

const unwrapResponse = (response, key) => {
    if (response?.[key]) return response[key];
    if (response?.data?.[key]) return response.data[key];
    if (response?.data) return response.data;
    return response;
};

// --------------------------------------------------
// Reusable Components
// --------------------------------------------------

function ProfileCard({ children, className = "" }) {
    return (
        <section
            className={`rounded-3xl border border-white/[0.05] bg-nestly-surface p-5 sm:p-8 ${className}`}
        >
            {children}
        </section>
    );
}

function SectionHeading({ icon: Icon, title, description }) {
    return (
        <div className="mb-7">
            <div className="flex items-center gap-2.5">
                <Icon size={18} className="text-nestly-primary" />

                <h2 className="font-grotesk text-lg font-semibold text-nestly-text">
                    {title}
                </h2>
            </div>

            {description && (
                <p className="mt-2 text-sm leading-relaxed text-nestly-muted">
                    {description}
                </p>
            )}
        </div>
    );
}

function ProfileField({
    label,
    icon: Icon,
    value,
    onChange,
    editable = false,
    type = "text",
    placeholder,
}) {
    return (
        <div className="min-w-0">
            <label className="mb-3 block text-[10px] font-bold uppercase tracking-[0.16em] text-nestly-muted">
                {label}
            </label>

            <div className="flex items-center gap-3">
                {Icon && (
                    <Icon
                        size={16}
                        className="shrink-0 text-nestly-muted"
                    />
                )}

                {editable ? (
                    <input
                        type={type}
                        value={value ?? ""}
                        onChange={onChange}
                        placeholder={placeholder || label}
                        className="w-full min-w-0 border-b border-white/10 bg-transparent py-2 text-sm text-nestly-text outline-none transition placeholder:text-nestly-muted/50 focus:border-nestly-primary"
                    />
                ) : (
                    <p className="min-w-0 break-words text-sm text-nestly-text">
                        {value || "Not provided"}
                    </p>
                )}
            </div>
        </div>
    );
}

function PrimaryButton({
    children,
    onClick,
    disabled = false,
    type = "button",
}) {
    return (
        <button
            type={type}
            onClick={onClick}
            disabled={disabled}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-nestly-primary px-6 py-2.5 text-sm font-semibold text-[#28180b] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
        >
            {children}
        </button>
    );
}

function SecondaryButton({ children, onClick, disabled = false }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-nestly-text transition hover:bg-white/[0.08] disabled:opacity-50"
        >
            {children}
        </button>)
}

function SettingsRow({ icon: Icon, title, description, action }) {
    return (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-nestly-green/60 text-nestly-amber">
                    <Icon size={18} />
                </div>

                <div>
                    <p className="text-sm font-medium text-nestly-text">
                        {title}
                    </p>

                    <p className="mt-1 text-xs text-nestly-muted">
                        {description}
                    </p>
                </div>
            </div>

            {action}
        </div>
    );
}

function FeedbackMessage({ message, type = "success" }) {
    if (!message) return null;

    const success = type === "success";

    return (
        <div
            role="status"
            className={`mb-5 flex items-start gap-3 rounded-xl border p-4 text-sm ${success
                ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"
                : "border-red-400/20 bg-red-400/10 text-red-300"
                }`}
        >
            {success ? (
                <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
            ) : (
                <CircleHelp size={17} className="mt-0.5 shrink-0" />
            )}

            {message}
        </div>
    );
}

// --------------------------------------------------
// Profile Hero
// --------------------------------------------------

function OwnerProfileHero({
    profile,
    onPhotoChange,
    uploading,
}) {
    return (
        <div className="relative overflow-hidden rounded-3xl border border-white/[0.05] bg-gradient-to-br from-nestly-green/60 to-nestly-surface p-6 sm:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                <div className="relative h-24 w-24 shrink-0">
                    <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-nestly-green text-nestly-amber">
                        {profile?.profile_picture_url ? (
                            <img
                                src={profile.profile_picture_url}
                                alt="Owner profile"
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            <UserRound
                                size={42}
                                strokeWidth={1.3}
                            />
                        )}
                    </div>

                    <label
                        title="Change profile picture"
                        className={`absolute -bottom-2 -right-2 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-nestly-surface bg-nestly-primary text-[#24170d] transition hover:scale-105 ${uploading
                            ? "pointer-events-none opacity-60"
                            : ""
                            }`}
                    >
                        {uploading ? (
                            <LoaderCircle
                                size={15}
                                className="animate-spin"
                            />
                        ) : (
                            <Camera size={15} />
                        )}

                        <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            disabled={uploading}
                            onChange={onPhotoChange}
                        />
                    </label>
                </div>

                <div className="min-w-0 flex-1">
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-nestly-green px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a8d1c3]">
                            <BadgeCheck size={12} />
                            Property Owner
                        </span>

                        {profile?.is_verified && (
                            <span className="inline-flex items-center gap-1 text-xs text-nestly-muted">
                                <ShieldCheck size={13} />
                                Verified account
                            </span>
                        )}
                    </div>

                    <h1 className="break-words font-grotesk text-2xl font-semibold tracking-tight text-nestly-text sm:text-3xl">
                        {profile?.name || "Your Name"}
                    </h1>

                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-nestly-muted">
                        <span className="flex items-center gap-2">
                            <Mail size={14} />
                            {profile?.email || "Email not available"}
                        </span>

                        <span className="flex items-center gap-2">
                            <Phone size={14} />
                            {profile?.phone || "Phone not provided"}
                        </span>
                    </div>
                </div>
            </div>
        </div>
    );
}

// --------------------------------------------------
// Personal Information
// --------------------------------------------------

function PersonalInformation({ profile, onSave }) {
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const [name, setName] = useState(profile?.name || "");
    const [phone, setPhone] = useState(profile?.phone || "");

    useEffect(() => {
        setName(profile?.name || "");
        setPhone(profile?.phone || "");
    }, [profile?.name, profile?.phone]);

    const cancel = () => {
        setName(profile?.name || "");
        setPhone(profile?.phone || "");
        setError("");
        setEditing(false);
    };

    const save = async () => {
        const nameError = validateName(name);
        if (nameError) {
            setError(nameError);
            return;
        }

        if (!/^[6-9]\d{9}$/.test(phone.trim())) {
            setError("Enter a valid 10-digit Indian mobile number.");
            return;
        }

        try {
            setSaving(true);
            setError("");

            await onSave({
                name: name.trim(),
                phone: phone.trim(),
            });

            setEditing(false);
        } catch (err) {
            setError(
                getErrorMessage(err, "Unable to update your information.")
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <ProfileCard>
            <SectionHeading
                icon={UserRound}
                title="Personal Information"
                description="Manage your owner profile and contact information."
            />

            <FeedbackMessage message={error} type="error" />

            <div className="grid gap-7 sm:grid-cols-2">
                <ProfileField
                    label="Full Name"
                    icon={UserRound}
                    value={name}
                    editable={editing}
                    onChange={(e) => setName(e.target.value)}
                />

                <ProfileField
                    label="Mobile Phone"
                    icon={Phone}
                    value={phone}
                    editable={editing}
                    onChange={(e) => setPhone(e.target.value)}
                />

                <ProfileField
                    label="Email Address"
                    icon={Mail}
                    value={profile?.email}
                />

                <ProfileField
                    label="Account Type"
                    icon={ShieldCheck}
                    value="Property Owner"
                />
            </div>

            <div className="mt-8 flex justify-end gap-3">
                {editing ? (
                    <>
                        <button
                            type="button"
                            onClick={cancel}
                            disabled={saving}
                            className="flex items-center gap-2 px-4 py-2 text-sm text-nestly-muted hover:text-white"
                        >
                            <X size={15} />
                            Cancel
                        </button>

                        <PrimaryButton
                            onClick={save}
                            disabled={saving}
                        >
                            {saving ? (
                                <LoaderCircle
                                    size={15}
                                    className="animate-spin"
                                />
                            ) : (
                                <Save size={15} />
                            )}

                            {saving ? "Saving..." : "Save Changes"}
                        </PrimaryButton>
                    </>
                ) : (
                    <SecondaryButton
                        onClick={() => setEditing(true)}
                    >
                        Edit Information
                    </SecondaryButton>
                )}
            </div>
        </ProfileCard>
    );
}

// --------------------------------------------------
// Bank Details
// --------------------------------------------------

function BankDetails({ bankDetails, onSave }) {
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    const [holder, setHolder] = useState(
        bankDetails?.account_holder_name_display || ""
    );

    const [account, setAccount] = useState("");
    const [ifsc, setIfsc] = useState("");

    useEffect(() => {
        setHolder(bankDetails?.account_holder_name_display || "");
    }, [bankDetails?.account_holder_name_display]);

    const cancel = () => {
        setHolder(bankDetails?.account_holder_name_display || "");
        setAccount("");
        setIfsc("");
        setError("");
        setEditing(false);
    };

    const save = async () => {
        if (!holder.trim()) {
            setError("Account holder name is required.");
            return;
        }

        if (!/^\d{9,18}$/.test(account.trim())) {
            setError("Enter a valid bank account number (9–18 digits).");
            return;
        }

        if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc.trim().toUpperCase())) {
            setError("Enter a valid IFSC code.");
            return;
        }

        try {
            setSaving(true);
            setError("");

            await onSave({
                account_holder_name_display: holder.trim(),
                account_number: account.trim(),
                ifsc_code: ifsc.trim().toUpperCase(),
            });

            setAccount("");
            setIfsc("");
            setEditing(false);
        } catch (err) {
            setError(
                getErrorMessage(err, "Unable to update bank details.")
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <ProfileCard>
            <SectionHeading
                icon={Landmark}
                title="Bank & Payout Details"
                description="Manage the bank account used for your property payouts."
            />

            <FeedbackMessage message={error} type="error" />

            <div className="mb-6 flex items-center gap-3 rounded-2xl border border-white/[0.04] bg-black/10 p-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-nestly-green text-nestly-amber">
                    <Wallet size={20} />
                </div>

                <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-nestly-text">
                        Payout Account
                    </p>

                    <p className="mt-1 text-xs text-nestly-muted">
                        {bankDetails?.masked_account_number
                            ? `Account ending ${bankDetails.masked_account_number.slice(-4)}`
                            : "No bank account added"}
                    </p>
                </div>

                <span className="rounded-full bg-nestly-green px-3 py-1 text-[10px] font-semibold text-[#a8d1c3]">
                    Encrypted
                </span>
            </div>

            <div className="grid gap-7 sm:grid-cols-2">
                <ProfileField
                    label="Account Holder"
                    icon={UserRound}
                    value={holder}
                    editable={editing}
                    onChange={(e) => setHolder(e.target.value)}
                />

                <ProfileField
                    label="IFSC Code"
                    icon={Landmark}
                    value={
                        editing
                            ? ifsc
                            : bankDetails?.masked_ifsc_code || "Not provided"
                    }
                    editable={editing}
                    onChange={(e) =>
                        setIfsc(e.target.value.toUpperCase())
                    }
                    placeholder="Enter IFSC"
                />

                {editing && (
                    <div className="sm:col-span-2">
                        <label className="mb-3 block text-[10px] font-bold uppercase tracking-[0.16em] text-nestly-muted">
                            Bank Account Number
                        </label>

                        <input
                            type="password"
                            autoComplete="new-password"
                            value={account}
                            onChange={(e) => setAccount(e.target.value)}
                            placeholder="Enter account number"
                            className="w-full rounded-xl border border-white/10 bg-black/10 px-4 py-3 text-sm text-nestly-text outline-none transition placeholder:text-nestly-muted/50 focus:border-nestly-primary"
                        />

                        <p className="mt-2 text-xs text-nestly-muted">
                            For security, your existing account number is never displayed.
                        </p>
                    </div>
                )}
            </div>

            <div className="mt-8 flex justify-end gap-3">
                {editing ? (
                    <>
                        <button
                            type="button"
                            onClick={cancel}
                            disabled={saving}
                            className="px-4 py-2 text-sm text-nestly-muted"
                        >
                            Cancel
                        </button>

                        <PrimaryButton
                            onClick={save}
                            disabled={saving}
                        >
                            {saving && (
                                <LoaderCircle
                                    size={15}
                                    className="animate-spin"
                                />
                            )}

                            {saving
                                ? "Updating..."
                                : "Update Bank Details"}
                        </PrimaryButton>
                    </>
                ) : (
                    <SecondaryButton
                        onClick={() => {
                            setEditing(true);
                            setIfsc("");
                            setAccount("");
                        }}
                    >
                        Update Bank Details
                    </SecondaryButton>
                )}
            </div>
        </ProfileCard>
    );
}

// --------------------------------------------------
// Main Owner Profile Page
// --------------------------------------------------

export default function OwnerProfilePage({
    onNavigate = () => { },
}) {
    const navigate = useNavigate();
    const { user, updateUser, logout } = useUser();

    const [profile, setProfile] = useState(user);
    const [bankDetails, setBankDetails] = useState(null);

    const [loading, setLoading] = useState(!user);
    const [photoUploading, setPhotoUploading] = useState(false);

    const [profileError, setProfileError] = useState("");
    const [bankError, setBankError] = useState("");
    const [successMessage, setSuccessMessage] = useState("");

    const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
    const [sendingReset, setSendingReset] = useState(false);
    const [resetError, setResetError] = useState("");
    const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

    useEffect(() => {
        let mounted = true;

        const loadProfile = async () => {
            try {
                setLoading(true);
                setProfileError("");
                setBankError("");

                const results = await Promise.allSettled([
                    getOwnerProfileApi(),
                    getOwnerBankDetailsApi(),
                ]);

                if (!mounted) return;

                if (results[0].status === "fulfilled") {
                    const loadedProfile = unwrapResponse(
                        results[0].value,
                        "profile"
                    );
                    setProfile(loadedProfile);
                    updateUser(loadedProfile);
                } else {
                    setProfileError(
                        getErrorMessage(
                            results[0].reason,
                            "Unable to load owner profile."
                        )
                    );
                }

                if (results[1].status === "fulfilled") {
                    setBankDetails(
                        unwrapResponse(results[1].value, "bank_details")
                    );
                } else {
                    setBankError(
                        getErrorMessage(
                            results[1].reason,
                            "Unable to load bank details."
                        )
                    );
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };

        loadProfile();

        return () => {
            mounted = false;
        };
    }, [updateUser]);

    // Update owner name and phone
    const handleProfileSave = async (data) => {
        setProfileError("");
        setSuccessMessage("");

        const response = await updateOwnerProfileApi(data);
        const updatedProfile = unwrapResponse(response, "profile");

        const mergedProfile = {
            ...updatedProfile,
            ...data,
        };

        setProfile((previous) => ({
            ...previous,
            ...mergedProfile,
        }));
        updateUser(mergedProfile);

        setSuccessMessage("Personal information updated.");
    };

    // Upload profile picture
    const handlePhotoChange = async (event) => {
        const input = event.target;
        const file = input.files?.[0];

        if (!file) return;

        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
            setProfileError("Please select a JPG, PNG or WEBP image.");
            input.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setProfileError("Profile picture must be smaller than 5 MB.");
            input.value = "";
            return;
        }

        try {
            setPhotoUploading(true);
            setProfileError("");
            setSuccessMessage("");

            const response = await updateOwnerProfilePictureApi(file);
            const updatedProfile = unwrapResponse(response, "profile");

            setProfile((previous) => ({
                ...previous,
                ...updatedProfile,
            }));
            updateUser(updatedProfile);

            setSuccessMessage("Profile picture updated.");
        } catch (error) {
            setProfileError(
                getErrorMessage(error, "Failed to upload profile picture.")
            );
        } finally {
            setPhotoUploading(false);
            input.value = "";
        }
    };

    // Update owner bank details
    const handleBankSave = async (data) => {
        setBankError("");
        setSuccessMessage("");

        const response = await updateOwnerBankDetailsApi(data);
        const updatedBankDetails = unwrapResponse(
            response,
            "bank_details"
        );

        setBankDetails((previous) => ({
            ...previous,
            ...updatedBankDetails,
        }));

        setSuccessMessage("Bank details updated.");
    };

    const normalizedEmail = profile?.email?.trim().toLowerCase();

    const handleResetPassword = async () => {
        if (sendingReset) return;

        if (!normalizedEmail) {
            setResetConfirmOpen(false);
            navigate("/forgot-password");
            return;
        }

        try {
            setSendingReset(true);
            setResetError("");

            await forgotPasswordApi(normalizedEmail);

            setResetConfirmOpen(false);
            navigate("/verify-email", {
                state: {
                    email: normalizedEmail,
                    fromForgotPassword: true,
                    resendAvailableInSeconds: 60,
                },
            });
        } catch (err) {
            setResetError(
                getErrorMessage(
                    err,
                    "Unable to start password reset. Please try again."
                )
            );
        } finally {
            setSendingReset(false);
        }
    };

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    if (loading) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-nestly-bg text-nestly-muted">
                <div className="flex items-center gap-3">
                    <LoaderCircle
                        size={20}
                        className="animate-spin text-nestly-primary"
                    />
                    Loading your profile...
                </div>
            </main>
        );
    }

    if (!profile) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-nestly-bg px-6 text-nestly-text">
                <div className="max-w-md text-center">
                    <CircleHelp
                        size={32}
                        className="mx-auto mb-4 text-nestly-primary"
                    />

                    <h1 className="font-grotesk text-xl">
                        Unable to load profile
                    </h1>

                    <p className="mt-3 text-sm text-nestly-muted">
                        {profileError}
                    </p>

                    <button
                        onClick={() => window.location.reload()}
                        className="mt-6 rounded-full bg-nestly-primary px-6 py-2.5 text-sm font-semibold text-[#28180b]"
                    >
                        Try Again
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-nestly-bg text-nestly-text">
            <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-12">


                <FeedbackMessage
                    message={profileError}
                    type="error"
                />

                <FeedbackMessage
                    message={bankError}
                    type="error"
                />

                <FeedbackMessage
                    message={successMessage}
                    type="success"
                />

                {/* Profile Hero */}
                <OwnerProfileHero
                    profile={profile}
                    onPhotoChange={handlePhotoChange}
                    uploading={photoUploading}
                />


                {/* Settings sections */}
                <div className="mt-8 space-y-6">
                    <PersonalInformation
                        profile={profile}
                        onSave={handleProfileSave}
                    />

                    <BankDetails
                        bankDetails={bankDetails || {}}
                        onSave={handleBankSave}
                    />

                    {/* Security */}
                    <ProfileCard>
                        <SectionHeading
                            icon={LockKeyhole}
                            title="Security & Authentication"
                            description="Keep your account and property information protected."
                        />

                        <SettingsRow
                            icon={KeyRound}
                            title="Reset Password"
                            description="Send a verification code to your registered email to reset your password."
                            action={
                                <SecondaryButton
                                    disabled={sendingReset}
                                    onClick={() => {
                                        setResetError("");
                                        setResetConfirmOpen(true);
                                    }}
                                >
                                    Reset Password
                                </SecondaryButton>
                            }
                        />

                        <div className="my-6 border-t border-white/[0.05]" />

                        <SettingsRow
                            icon={Bell}
                            title="Notifications"
                            description="Manage booking and payout notifications."
                            action={
                                <SecondaryButton
                                    onClick={() =>
                                        onNavigate("notifications")
                                    }
                                >
                                    Preferences
                                </SecondaryButton>
                            }
                        />
                    </ProfileCard>

                    {/* Account management */}
                    <ProfileCard className="bg-black/10">
                        <SectionHeading
                            icon={ShieldCheck}
                            title="Account Management"
                            description="Manage your account access and assistance."
                        />

                        <SettingsRow
                            icon={CircleHelp}
                            title="Owner Support"
                            description="Get help with listings or payouts."
                            action={
                                <button
                                    onClick={() => onNavigate("support")}
                                    className="flex items-center gap-1 text-xs text-nestly-muted transition hover:text-nestly-primary"
                                >
                                    Contact Support
                                    <ArrowUpRight size={14} />
                                </button>
                            }
                        />

                        <div className="my-5 border-t border-white/[0.05]" />

                        <SettingsRow
                            icon={LogOut}
                            title="Sign Out"
                            description="Sign out from your Nestly account."
                            action={
                                <button
                                    type="button"
                                    onClick={() => setLogoutConfirmOpen(true)}
                                    className="rounded-full border border-red-400/20 px-4 py-2 text-xs text-red-300 transition hover:bg-red-400/10"
                                >
                                    Log Out
                                </button>
                            }
                        />
                    </ProfileCard>
                </div>

                {/* Footer */}
                <div className="py-10 text-center">
                    <p className="text-[11px] text-nestly-muted/60">
                        ◈ Secure Owner Portal · Nestly
                    </p>
                </div>
            </div>

            <ConfirmationModal
                open={resetConfirmOpen}
                icon={KeyRound}
                title="Reset Password?"
                description={
                    normalizedEmail
                        ? `We will send a 6-digit verification code to ${normalizedEmail} to reset your password.`
                        : "You will be redirected to enter your email address and reset your password."
                }
                confirmLabel={normalizedEmail ? "Send Code" : "Continue"}
                loadingLabel="Sending Code..."
                loading={sendingReset}
                error={resetError}
                onConfirm={handleResetPassword}
                onClose={() => setResetConfirmOpen(false)}
            />

            <ConfirmationModal
                open={logoutConfirmOpen}
                icon={LogOut}
                title="Log Out?"
                description="Are you sure you want to end your current owner session on this device?"
                confirmLabel="Log Out"
                variant="danger"
                onConfirm={handleLogout}
                onClose={() => setLogoutConfirmOpen(false)}
            />
        </main>
    );
}
