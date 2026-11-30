const steps = [
    "Basic Info",
    "Location",
    "Amenities",
    "Photos",
    "Spatial Specs",
    "House Rules",
    "Nightly Rates",
    "Review & Publish",
];

export default function StepProgress({ currentStep, onStepClick }) {
    return (
        <div className="mx-auto w-full max-w-7xl px-4 sm:px-6">
            <div className="mt-4 rounded-3xl bg-[#101d19] p-4">
                <div className="grid grid-cols-4 gap-3 lg:grid-cols-8">
                    {steps.map((label, index) => (
                        <button
                            key={label}
                            type="button"
                            onClick={() => {
                                if (index < currentStep) {
                                    onStepClick(index);
                                }
                            }}
                            className="text-left"
                        >
                            <div
                                className={`h-1.5 rounded-full transition ${index <= currentStep
                                        ? "bg-[#f38c3c]"
                                        : "bg-[#263832]"
                                    }`}
                            />

                            <p
                                className={`mt-2 text-[9px] leading-4 sm:text-[10px] ${index === currentStep
                                        ? "text-[#ffb77d]"
                                        : "text-[#a9b9b3]"
                                    }`}
                            >
                                {index + 1}. {label}
                            </p>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}