export default function WizardFooter({
    step,
    totalSteps,
    loading,
    onBack,
    onNext,
    onSaveDraft,
    onSubmit,
}) {
    return (
        <footer className="sticky bottom-0 border-t border-white/5 bg-[#091512]/95 backdrop-blur">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
                <button
                    type="button"
                    onClick={onBack}
                    disabled={step === 0}
                    className="rounded-full bg-[#1c2925] px-5 py-3 text-sm text-[#c5d0cb] transition hover:bg-[#243832] disabled:cursor-not-allowed disabled:opacity-40"
                >
                    ← Back
                </button>

                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={onSaveDraft}
                        className="rounded-full bg-[#1c2925] px-4 py-3 text-sm text-[#c5d0cb] transition hover:bg-[#243832]"
                    >
                        Save Draft
                    </button>

                    {step < totalSteps - 1 ? (
                        <button
                            type="button"
                            onClick={onNext}
                            className={primaryButton}
                        >
                            Next Step →
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onSubmit}
                            disabled={loading}
                            className={`${primaryButton} disabled:cursor-not-allowed disabled:opacity-50`}
                        >
                            {loading ? "Submitting..." : "Submit Property"}
                        </button>
                    )}
                </div>
            </div>
        </footer>
    );
}

const primaryButton =
    "rounded-full bg-[#f38c3c] px-5 py-3 text-sm font-medium text-[#321d10] transition hover:bg-[#ffb77d]";