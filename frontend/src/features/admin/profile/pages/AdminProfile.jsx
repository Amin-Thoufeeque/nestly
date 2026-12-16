
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    ShieldCheck,
    LockKeyhole,
    LogOut,
    ChevronRight,
    KeyRound,
} from "lucide-react";

import { useUser } from "../../../../app/provider/UserContext";
import { forgotPasswordApi } from "../../../auth/api/authApi";
import ConfirmationModal from "../../../shared/components/ConfirmationModal";
import { getAdminProfileApi } from "../api/AdminProfileApi";
import PersonalInformation from "../../components/profile/PersonalInfo";
import ProfileCard from "../../components/profile/ProfileCard";
import SectionHeader from "../../components/profile/SectionHeader";
import { ProfileHero } from "../../components/profile/ProfileHero";

/* ----------------------------------
   Reusable Action Row
---------------------------------- */

function ActionRow({
    icon: Icon,
    title,
    description,
    action,
    onClick,
    disabled = false,
}) {
    return (
        <div className="flex flex-col justify-between gap-4 border-b border-white/5 py-5 last:border-0 sm:flex-row sm:items-center">
            <div className="flex items-start gap-4">
                <div className="rounded-xl bg-nestly-green p-3 text-nestly-amber">
                    <Icon size={18} />
                </div>

                <div>
                    <h3 className="text-sm font-semibold text-nestly-text">
                        {title}
                    </h3>

                    <p className="mt-1 text-sm leading-relaxed text-nestly-muted">
                        {description}
                    </p>
                </div>
            </div>

            <button
                type="button"
                onClick={onClick}
                disabled={disabled}
                className="flex shrink-0 items-center gap-2 self-start rounded-lg px-3 py-2 text-sm font-medium text-nestly-amber transition hover:bg-nestly-green disabled:cursor-not-allowed disabled:opacity-50 sm:self-center"
            >
                {action}
                <ChevronRight size={16} />
            </button>
        </div>
    );
}

/* ----------------------------------
   Security Section
---------------------------------- */

function SecuritySection({ email }) {
    const navigate = useNavigate();
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [sendingReset, setSendingReset] = useState(false);
    const [resetError, setResetError] = useState("");

    const normalizedEmail = email?.trim().toLowerCase();

    const handleResetPassword = async () => {
        if (sendingReset) return;

        if (!normalizedEmail) {
            setConfirmOpen(false);
            navigate("/forgot-password");
            return;
        }

        try {
            setSendingReset(true);
            setResetError("");

            await forgotPasswordApi(normalizedEmail);

            setConfirmOpen(false);
            navigate("/verify-email", {
                state: {
                    email: normalizedEmail,
                    fromForgotPassword: true,
                    resendAvailableInSeconds: 60,
                },
            });
        } catch (err) {
            setResetError(
                err.response?.data?.error?.message ||
                err.response?.data?.detail ||
                "Unable to start password reset. Please try again."
            );
        } finally {
            setSendingReset(false);
        }
    };

    return (
        <>
            <ProfileCard>
                <SectionHeader
                    icon={LockKeyhole}
                    title="Security & Authentication"
                    description="Protect your administrator account and credentials."
                />

                <div>
                    <ActionRow
                        icon={KeyRound}
                        title="Reset Password"
                        description="Send a verification code to your registered email to reset your password."
                        action="Reset Password"
                        disabled={sendingReset}
                        onClick={() => {
                            setResetError("");
                            setConfirmOpen(true);
                        }}
                    />
                </div>
            </ProfileCard>

            <ConfirmationModal
                open={confirmOpen}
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
                onClose={() => setConfirmOpen(false)}
            />
        </>
    );
}

/* ----------------------------------
   Logout Section
---------------------------------- */

function LogoutSection() {
    const navigate = useNavigate();
    const { logout } = useUser();
    const [confirmOpen, setConfirmOpen] = useState(false);

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <>
            <ProfileCard>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3">
                        <div className="rounded-xl bg-red-500/10 p-2.5 text-red-400">
                            <LogOut size={19} />
                        </div>

                        <div>
                            <h2 className="font-grotesk text-lg font-semibold text-nestly-text">
                                Sign Out
                            </h2>

                            <p className="mt-1 text-sm text-nestly-muted">
                                End your current administrator session on this device.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => setConfirmOpen(true)}
                        className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-red-400/20 bg-red-500/10 px-5 py-2.5 text-sm font-medium text-red-300 transition hover:bg-red-500/20 sm:self-center"
                    >
                        <LogOut size={16} />
                        Log Out
                    </button>
                </div>
            </ProfileCard>

            <ConfirmationModal
                open={confirmOpen}
                icon={LogOut}
                title="Log Out?"
                description="Are you sure you want to end your current administrator session on this device?"
                confirmLabel="Log Out"
                variant="danger"
                onConfirm={handleLogout}
                onClose={() => setConfirmOpen(false)}
            />
        </>
    );
}

/* ----------------------------------
   Loading State
---------------------------------- */

function ProfileLoading() {
    return (
        <div className="flex min-h-[60vh] items-center justify-center">
            <div className="text-center">
                <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-nestly-green border-t-nestly-primary" />

                <p className="text-sm text-nestly-muted">
                    Loading administrator profile...
                </p>
            </div>
        </div>
    );
}

/* ----------------------------------
   Main Admin Profile Page
---------------------------------- */

export default function AdminProfile() {
    const { user, updateUser } = useUser();
    const [profile, setProfile] = useState(user);
    const [loading, setLoading] = useState(!user);
    const [error, setError] = useState("");

    useEffect(() => {
        let isMounted = true;

        const fetchProfile = async () => {
            try {
                const data = await getAdminProfileApi();

                if (isMounted) {
                    setProfile(data);
                    updateUser(data);
                }
            } catch (err) {
                if (isMounted) {
                    setProfile((current) => {
                        if (!current) {
                            setError(
                                err.response?.data?.detail ||
                                "Unable to load administrator profile."
                            );
                        }
                        return current;
                    });
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        fetchProfile();

        return () => {
            isMounted = false;
        };
    }, [updateUser]);

    const handleProfileUpdated = (updatedProfile) => {
        setProfile((prev) => ({
            ...prev,
            ...updatedProfile,
        }));
        updateUser(updatedProfile);
    };

    return (
        <div className="min-h-screen bg-nestly-bg font-sans text-nestly-text">

            <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-10">

                {/* Page Header */}
                <header className="mb-8">

                    <h1 className="font-grotesk text-3xl font-semibold tracking-tight text-nestly-text">
                        Account Settings
                    </h1>

                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-nestly-muted">
                        Manage your administrator identity, personal information, and account security.
                    </p>
                </header>

                {/* Content */}
                {loading ? (
                    <ProfileLoading />
                ) : error ? (
                    <div className="rounded-2xl border border-red-500/10 bg-red-500/5 p-6 text-sm text-red-400">
                        {error}
                    </div>
                ) : (
                    <>
                        <ProfileHero
                            profile={profile}
                            onProfileUpdated={handleProfileUpdated}
                        />

                        <div className="mt-6 space-y-6">
                            <PersonalInformation
                                profile={profile}
                                onProfileUpdated={handleProfileUpdated}
                            />

                            <SecuritySection email={profile?.email} />

                            <LogoutSection />
                        </div>

                        {/* Security Footer */}
                        <div className="mt-10 flex items-center justify-center gap-2 text-xs text-nestly-muted/70">
                            <ShieldCheck size={14} className="text-nestly-primary" />
                            Nestly Secure Administration
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
