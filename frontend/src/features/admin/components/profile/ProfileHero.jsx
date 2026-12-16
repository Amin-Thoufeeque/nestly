import ProfileCard from "./ProfileCard";
import { useState } from "react";
import { Camera, CircleUserRound, ShieldCheck } from "lucide-react";
import { updateAdminProfilePhotoApi } from "../../profile/api/AdminProfileApi"

export function ProfileHero({ profile, onProfileUpdated }) {
    const [preview, setPreview] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");

    const photo =
        preview ||
        profile?.profile_photo ||
        profile?.avatar ||
        profile?.photo;

    const handlePhotoChange = async (event) => {
        const file = event.target.files?.[0];

        if (!file) return;

        event.target.value = "";

        if (!file.type.startsWith("image/")) {
            setError("Please select a valid image.");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setError("Image size must be less than 5MB.");
            return;
        }

        const localPreview = URL.createObjectURL(file);

        setPreview(localPreview);
        setError("");
        setUploading(true);

        try {
            const updatedProfile = await updateAdminProfilePhotoApi(file);
            onProfileUpdated?.(updatedProfile);
        } catch (error) {
            setError(
                error.response?.data?.detail ||
                "Unable to update profile picture."
            );
        } finally {
            URL.revokeObjectURL(localPreview);
            setUploading(false);
        }
    };

    return (
        <ProfileCard>
            <div className="flex flex-col items-center gap-5 sm:flex-row">

                {/* Profile Avatar */}
                <div className="relative shrink-0">

                    <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-nestly-green text-nestly-amber">
                        {profile?.profile_picture_url ? (
                            <img
                                src={profile.profile_picture_url}
                                alt="Profile picture"
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            <CircleUserRound className="h-16 w-16" strokeWidth={1.5} />
                        )}
                    </div>

                    {/* Upload Button */}
                    <label
                        className={`absolute -bottom-2 -right-2 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border-2 border-nestly-surface bg-nestly-primary text-nestly-bg shadow-lg transition hover:bg-nestly-amber ${uploading
                            ? "pointer-events-none opacity-60"
                            : ""
                            }`}
                        title="Change profile photo"
                    >
                        {uploading ? (
                            <div className="h-4 w-4 animate-spin rounded-full border-2 border-nestly-bg/30 border-t-nestly-bg" />
                        ) : (
                            <Camera size={17} />
                        )}

                        <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            disabled={uploading}
                            onChange={handlePhotoChange}
                        />
                    </label>
                </div>

                {/* Identity */}
                <div className="flex-1 text-center sm:text-left">
                    <div className="mb-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start">

                        <span className="text-xs font-bold uppercase tracking-widest text-nestly-amber">
                            Administrator Account
                        </span>

                        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-400">
                            Active
                        </span>
                    </div>

                    <h1 className="font-grotesk text-2xl font-semibold text-nestly-text">
                        {profile?.name || profile?.full_name || "Administrator"}
                    </h1>

                    <p className="mt-2 text-sm text-nestly-muted">
                        {profile?.email}
                    </p>

                    <p className="mt-2 text-xs text-nestly-muted">
                        {uploading
                            ? "Uploading your photo..."
                            : "Click the camera icon to change your photo"}
                    </p>

                    {error && (
                        <p className="mt-2 text-xs text-red-400">
                            {error}
                        </p>
                    )}
                </div>

                {/* Role */}
                <div className="rounded-xl border border-white/5 bg-nestly-bg px-5 py-4 text-center">
                    <ShieldCheck className="mx-auto mb-2 text-nestly-primary" />

                    <p className="text-xs text-nestly-muted">
                        Access Level
                    </p>

                    <p className="mt-1 text-sm font-semibold text-nestly-amber">
                        {profile?.role || "ADMIN"}
                    </p>
                </div>
            </div>
        </ProfileCard>
    );
}
