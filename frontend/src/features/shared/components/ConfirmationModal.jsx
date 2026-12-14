import { useEffect } from "react";
import { X } from "lucide-react";

/**
 * Reusable confirmation dialog for destructive or sensitive actions.
 */
export default function ConfirmationModal({
    open,
    icon: Icon,
    title,
    description,
    confirmLabel,
    loadingLabel,
    loading = false,
    error = "",
    variant = "primary",
    onConfirm,
    onClose,
}) {
    useEffect(() => {
        if (!open) return;

        const handleKeyDown = (event) => {
            if (event.key === "Escape" && !loading) {
                onClose();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [open, loading, onClose]);

    if (!open) return null;

    const isDanger = variant === "danger";

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
            onClick={() => {
                if (!loading) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="confirmation-modal-title"
                className="w-full max-w-md rounded-2xl border border-white/10 bg-nestly-surface p-6 shadow-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="mb-4 flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3">
                        {Icon && (
                            <div
                                className={`rounded-xl p-2.5 ${isDanger
                                    ? "bg-red-500/10 text-red-400"
                                    : "bg-nestly-primary/10 text-nestly-amber"
                                    }`}
                            >
                                <Icon size={19} />
                            </div>
                        )}

                        <h2
                            id="confirmation-modal-title"
                            className="font-grotesk text-lg font-semibold text-nestly-text"
                        >
                            {title}
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        aria-label="Close confirmation dialog"
                        className="rounded-lg p-1 text-nestly-muted transition hover:bg-white/5 hover:text-nestly-text disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <X size={18} />
                    </button>
                </div>

                <p className="text-sm leading-relaxed text-nestly-muted">
                    {description}
                </p>

                {error && (
                    <div
                        role="alert"
                        className="mt-4 rounded-xl border border-red-500/15 bg-red-500/10 px-4 py-3 text-sm text-red-400"
                    >
                        {error}
                    </div>
                )}

                <div className="mt-6 flex justify-end gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="rounded-xl px-4 py-2 text-sm font-medium text-nestly-muted transition hover:bg-white/5 hover:text-nestly-text disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        Cancel
                    </button>

                    <button
                        type="button"
                        onClick={onConfirm}
                        disabled={loading}
                        className={`rounded-xl border px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${isDanger
                            ? "border-red-400/20 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                            : "border-nestly-primary/30 bg-nestly-primary/15 text-nestly-amber hover:bg-nestly-primary/25"
                            }`}
                    >
                        {loading ? (loadingLabel || confirmLabel) : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
