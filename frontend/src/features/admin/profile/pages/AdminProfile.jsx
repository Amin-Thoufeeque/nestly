
import { useEffect, useState } from "react";
import {
    ShieldCheck,
    Mail,
    LockKeyhole,
    Monitor,
    ChevronRight,
    KeyRound,
} from "lucide-react";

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
                className="flex shrink-0 items-center gap-2 self-start rounded-lg px-3 py-2 text-sm font-medium text-nestly-amber transition hover:bg-nestly-green sm:self-center"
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

function SecuritySection() {
    return (
        <ProfileCard>
            <SectionHeader
                icon={LockKeyhole}
                title="Security & Authentication"
                description="Protect your administrator account and credentials."
            />

            <div>
                <ActionRow
                    icon={KeyRound}
                    title="Account Password"
                    description="Maintain a strong password to protect your account."
                    action="Change Password"
                    onClick={() => {
                        // Connect your change-password route here.
                    }}
                />

                <ActionRow
                    icon={Mail}
                    title="Email Verification"
                    description="Your registered email is used for authentication and recovery."
                    action="View Status"
                    onClick={() => {
                        // Connect your verification status here.
                    }}
                />

                <ActionRow
                    icon={ShieldCheck}
                    title="Administrator Permissions"
                    description="Review your role and administrative access."
                    action="View Permissions"
                    onClick={() => {
                        // Connect your permissions page here.
                    }}
                />
            </div>
        </ProfileCard>
    );
}

/* ----------------------------------
   Session Section
---------------------------------- */

function SessionSection() {
    return (
        <ProfileCard>
            <SectionHeader
                icon={Monitor}
                title="Session Management"
                description="Manage your account access and active sessions."
            />

            <div className="flex flex-col gap-4 rounded-xl border border-white/5 bg-nestly-bg p-5 sm:flex-row sm:items-center">
                <div className="rounded-xl bg-nestly-green p-3 text-nestly-amber">
                    <Monitor size={20} />
                </div>

                <div className="flex-1">
                    <p className="text-sm font-semibold text-nestly-text">
                        Current Session
                    </p>

                    <p className="mt-1 text-xs text-nestly-muted">
                        This browser session
                    </p>
                </div>

                <span className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    Active
                </span>
            </div>
        </ProfileCard>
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
    const [profile, setProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let isMounted = true;

        const fetchProfile = async () => {
            try {
                const data = await getAdminProfileApi();

                if (isMounted) {
                    setProfile(data);
                }
            } catch (err) {
                if (isMounted) {
                    setError(
                        err.response?.data?.detail ||
                        "Unable to load administrator profile."
                    );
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
    }, []);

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
                        <ProfileHero profile={profile} />

                        <div className="mt-6 space-y-6">
                            <PersonalInformation profile={profile} onProfileUpdated={(updatedProfile) =>
                                setProfile((prev) => ({
                                    ...prev,
                                    ...updatedProfile,
                                }))} />

                            <SecuritySection />

                            <SessionSection />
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
