import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import StepProgress from "../../../features/shared/components/add-update-property/StepProgress";
import StepBasicInfo from "../../../features/shared/components/add-update-property/StepBasicInfo";
import StepLocation from "../../../features/shared/components/add-update-property/StepLocation";
import StepAmenities from "../../../features/shared/components/add-update-property/StepAmenities";
import StepPhotos from "../../../features/shared/components/add-update-property/StepPhotos";
import StepSpatialSpecs from "../../../features/shared/components/add-update-property/StepSpatialSpecs";
import StepHouseRules from "../../../features/shared/components/add-update-property/StepHouseRules";
import StepNightlyRates from "../../../features/shared/components/add-update-property/StepNightlyRates";
import StepReview from "../../../features/shared/components/add-update-property/StepReviewAndPublish";
import WizardFooter from "../../../features/shared/components/add-update-property/WizardFooter";

import {
    getPropertyDetailsApi,
    updatePropertyApi,
} from "../api/updatePropertyApi";

import { validatePropertyStep } from "../utils/PropertyValidation";
import { buildPropertyUpdateFormData } from "../utils/PropertyUpdateFormData";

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

    existing_images: [],
    new_images: [],
    remove_photo_ids: [],
    cover_photo_id: "",
    cover_photo_index: null,

    max_guests: "",
    bedrooms: "",
    beds: "",
    bathrooms: "",

    features: {},
    house_rules: {},

    price_per_night_paise: "",
};

export default function UpdatePropertyPage() {
    const { propertyId } = useParams();
    const navigate = useNavigate();

    const [step, setStep] = useState(0);
    const [data, setData] = useState(initialData);

    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(true);

    // Load existing property
    useEffect(() => {
        let cancelled = false;

        const fetchProperty = async () => {
            try {
                const response = await getPropertyDetailsApi(propertyId);

                const property =
                    response.data.property ?? response.data;

                if (cancelled) return;

                const state =
                    property.state?.id ??
                    property.state_id ??
                    property.state ??
                    "";

                const district =
                    property.district?.name ??
                    property.district_name ??
                    property.district ??
                    "";

                const city =
                    property.city?.name ??
                    property.city_name ??
                    property.city ??
                    "";

                setData({
                    ...initialData,

                    title: property.title ?? "",
                    description: property.description ?? "",

                    state,
                    district,
                    city,

                    locality: property.locality ?? "",
                    full_address: property.full_address ?? "",
                    pin_code: property.pin_code ?? "",
                    latitude: property.latitude ?? "",
                    longitude: property.longitude ?? "",

                    amenities: (property.amenities ?? []).map(
                        (amenity) =>
                            typeof amenity === "string"
                                ? amenity
                                : amenity.name
                    ),

                    existing_images: property.photos ?? [],
                    new_images: [],
                    remove_photo_ids: [],

                    cover_photo_id:
                        property.photos?.find(
                            (photo) => photo.is_cover
                        )?.id ?? "",

                    cover_photo_index: null,

                    max_guests: property.max_guests ?? "",
                    bedrooms: property.bedrooms ?? "",
                    beds: property.beds ?? "",
                    bathrooms: property.bathrooms ?? "",

                    features: property.features ?? {},
                    house_rules: property.house_rules ?? {},

                    price_per_night_paise:
                        property.price_per_night_paise ?? "",
                });
            } catch (err) {
                if (!cancelled) {
                    console.error("Failed to fetch property:", err);
                    setError("Failed to load property details.");
                }
            } finally {
                if (!cancelled) {
                    setFetching(false);
                }
            }
        };

        fetchProperty();

        return () => {
            cancelled = true;
        };
    }, [propertyId]);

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

        // Validate required steps.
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
            const formData = buildPropertyUpdateFormData(data);

            const response = await updatePropertyApi(
                propertyId,
                formData
            );

            navigate("/owner/my-properties", {
                state: {
                    successMessage:
                        response.data.message ??
                        "Property updated successfully.",
                },
            });
        } catch (err) {
            console.error("Property update failed:", err);
            console.error("Backend response:", err.response?.data);

            const responseData = err.response?.data;

            if (responseData?.error?.details) {
                const errors = Object.entries(
                    responseData.error.details
                )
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
            } else if (responseData?.error?.message) {
                setError(responseData.error.message);
            } else if (responseData?.message) {
                setError(responseData.message);
            } else {
                setError(
                    "Something went wrong while updating your property."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    const saveDraft = () => {
        console.log("Property update draft:", data);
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

    if (fetching) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#091512] text-[#d8e2dd]">
                <p className="text-sm text-[#b7c7c0]">
                    Loading property details...
                </p>
            </div>
        );
    }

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
                            {"PROPERTY EDITOR"}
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
                            Property Update
                        </p>

                        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">
                            {step === 0
                                ? "Update Property Information"
                                : STEPS[step]}
                        </h1>

                        <p className="mt-2 text-sm leading-6 text-[#b7c7c0]">
                            {step === 0
                                ? "Update the identity and description of your property."
                                : step === 1
                                    ? "Update the property location and address."
                                    : step === 2
                                        ? "Update the amenities your property offers."
                                        : step === 3
                                            ? "Manage your property photos and cover photo."
                                            : step === 4
                                                ? "Update the spatial configuration."
                                                : step === 5
                                                    ? "Update the rules guests must follow."
                                                    : step === 6
                                                        ? "Update the nightly rate."
                                                        : "Review your property changes before saving."}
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