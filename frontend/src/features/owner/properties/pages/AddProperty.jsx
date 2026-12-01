import { useState } from "react";
import { useNavigate } from "react-router-dom";

import StepProgress from "../../../shared/components/add-update-property/StepProgress";
import StepBasicInfo from "../../../shared/components/add-update-property/StepBasicInfo";
import StepLocation from "../../../shared/components/add-update-property/StepLocation";
import StepAmenities from "../../../shared/components/add-update-property/StepAmenities";
import StepPhotos from "../../../shared/components/add-update-property/StepPhotos";
import StepSpatialSpecs from "../../../shared/components/add-update-property/StepSpatialSpecs";
import StepHouseRules from "../../../shared/components/add-update-property/StepHouseRules";
import StepNightlyRates from "../../../shared/components/add-update-property/StepNightlyRates";
import StepReview from "../../../shared/components/add-update-property/StepReviewAndPublish";
import WizardFooter from "../../../shared/components/add-update-property/WizardFooter";

import { createPropertyApi } from "../api/propertyApi";
import { validatePropertyStep } from "../../../shared/utils/PropertyValidation";
import { buildPropertyFormData } from "../utils/PropertyFormData";

const STEPS = [
    "Basic Info",
    "Location",
    "Amenities",
    "Photos",
    "Spatial Specs",
    "House Rules",
    "Nightly Rates",
    "Review & Publish",
];

const initialData = {
    title: "",
    description: "",

    state: "",
    district: "",
    city: "",
    locality: "",
    full_address: "",
    pin_code: "",
    latitude: "",
    longitude: "",

    amenities: [],

    images: [],
    cover_photo_index: 0,

    max_guests: "",
    bedrooms: "",
    beds: "",
    bathrooms: "",

    features: {},
    house_rules: {},

    price_per_night_paise: "",
};

export default function AddPropertyPage() {
    const navigate = useNavigate();

    const [step, setStep] = useState(0);
    const [data, setData] = useState(initialData);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const update = (field, value) => {
        setData((prev) => ({
            ...prev,
            [field]: value,
        }));
    };

    const nextStep = () => {
        const validationError = validatePropertyStep(step, data);

        if (validationError) {
            setError(validationError);
            return;
        }

        setError("");
        setStep((prev) => Math.min(prev + 1, STEPS.length - 1));
    };

    const previousStep = () => {
        setError("");
        setStep((prev) => Math.max(prev - 1, 0));
    };

    const goToStep = (targetStep) => {
        setError("");
        setStep(targetStep);
    };

    const submitProperty = async () => {
        setError("");

        // Validate all relevant steps before submission.
        for (const stepIndex of [0, 1, 3, 4, 6]) {
            const validationError = validatePropertyStep(
                stepIndex,
                data
            );

            if (validationError) {
                setStep(stepIndex);
                setError(validationError);
                return;
            }
        }

        setLoading(true);

        try {
            const formData = buildPropertyFormData(data);

            const response = await createPropertyApi(formData);

            navigate("/owner/my-properties", {
                state: {
                    successMessage: response.message,
                },
            });
        } catch (err) {
            console.error("Property submission failed:", err);
            console.error("Backend response:", err.response?.data);

            const responseData = err.response?.data;

            if (responseData?.message) {
                setError(responseData.message);
            } else if (responseData && typeof responseData === "object") {
                const errors = Object.entries(responseData)
                    .map(([key, value]) => {
                        const message = Array.isArray(value)
                            ? value.join(", ")
                            : typeof value === "object"
                                ? JSON.stringify(value)
                                : String(value);

                        return `${key}: ${message}`;
                    })
                    .join(" | ");

                setError(errors);
            } else {
                setError(
                    "Something went wrong while submitting your property."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    const saveDraft = () => {
        // Draft persistence can be implemented later.
        console.log("Property draft:", data);
    };

    const renderStep = () => {
        switch (step) {
            case 0:
                return <StepBasicInfo data={data} update={update} />;

            case 1:
                return <StepLocation data={data} update={update} />;

            case 2:
                return <StepAmenities data={data} update={update} />;

            case 3:
                return <StepPhotos data={data} update={update} />;

            case 4:
                return <StepSpatialSpecs data={data} update={update} />;

            case 5:
                return <StepHouseRules data={data} update={update} />;

            case 6:
                return <StepNightlyRates data={data} update={update} />;

            case 7:
                return (
                    <StepReview
                        data={data}
                        onEdit={goToStep}
                    />
                );

            default:
                return null;
        }
    };

    return (
        <div className="flex min-h-screen flex-col bg-[#091512] text-[#d8e2dd]">
            {/* Header */}
            <header className="border-b border-white/5">
                <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-6">
                    <div className="flex items-center gap-3">
                        <span className="text-xl font-semibold">
                            Nestly
                        </span>

                        <span className="rounded-full bg-[#1c2925] px-3 py-1 text-[10px] font-semibold text-[#ffa66e]">
                            HOST MODE
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={() =>
                            navigate("/owner/my-properties")
                        }
                        className="rounded-full bg-[#1c2925] px-4 py-2 text-xs text-[#c5d0cb] hover:bg-[#243832]"
                    >
                        Exit
                    </button>
                </div>
            </header>

            {/* Progress */}
            <StepProgress
                currentStep={step}
                onStepClick={goToStep}
            />

            {/* Content */}
            <main className="flex flex-1 items-start justify-center px-4 py-10 sm:px-6 lg:py-16">
                <div className="w-full max-w-2xl rounded-[28px] bg-[#16231f] p-5 sm:p-8 lg:p-10">
                    <div className="mb-8">
                        <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#ffb77d]">
                            Property Submission
                        </p>

                        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                            {step === 0
                                ? "Basic Architecture & Identity"
                                : STEPS[step]}
                        </h1>

                        <p className="mt-2 text-sm leading-6 text-[#b7c7c0]">
                            {step === 0
                                ? "Define the identity and description of your property."
                                : step === 1
                                    ? "Provide the property location and address."
                                    : step === 2
                                        ? "Add the amenities your property offers."
                                        : step === 3
                                            ? "Upload property photos and select a cover photo."
                                            : step === 4
                                                ? "Define the spatial configuration of your property."
                                                : step === 5
                                                    ? "Set the rules guests must follow."
                                                    : step === 6
                                                        ? "Set the nightly rate for your property."
                                                        : "Review your property details before submission."}
                        </p>
                    </div>

                    {error && (
                        <div className="mb-6 rounded-2xl border border-red-900/50 bg-red-950/30 p-4 text-sm text-red-300">
                            {error}
                        </div>
                    )}

                    {renderStep()}
                </div>
            </main>

            {/* Footer */}
            <WizardFooter
                step={step}
                totalSteps={STEPS.length}
                loading={loading}
                onBack={previousStep}
                onNext={nextStep}
                onSaveDraft={saveDraft}
                onSubmit={submitProperty}
            />
        </div>
    );
}