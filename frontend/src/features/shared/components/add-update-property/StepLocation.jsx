import { useEffect, useState } from "react";
import FormField from "./shared/FormField";

import {
    getCitySuggestionsApi,
    getStatesApi,
    getDistrictSuggestionsApi,
} from "../../api/getLocationSuggestionApi";

export default function StepLocation({ data, update }) {
    const [states, setStates] = useState([]);
    const [districtSuggestions, setDistrictSuggestions] = useState([]);
    const [citySuggestions, setCitySuggestions] = useState([]);

    const [loadingStates, setLoadingStates] = useState(false);
    const [loadingDistricts, setLoadingDistricts] = useState(false);
    const [loadingCities, setLoadingCities] = useState(false);

    const [showDistrictSuggestions, setShowDistrictSuggestions] =
        useState(false);
    const [showCitySuggestions, setShowCitySuggestions] =
        useState(false);

    const [locationError, setLocationError] = useState("");

    // =========================
    // NORMALIZE EXISTING VALUES
    // =========================

    const stateValue =
        typeof data.state === "object" && data.state !== null
            ? String(data.state.id ?? "")
            : String(data.state ?? "");

    const districtValue =
        typeof data.district === "object" && data.district !== null
            ? data.district.name ?? ""
            : data.district ?? "";

    const cityValue =
        typeof data.city === "object" && data.city !== null
            ? data.city.name ?? ""
            : data.city ?? "";

    const localityValue = data.locality ?? "";
    const addressValue = data.full_address ?? "";
    const pinCodeValue = data.pin_code ?? "";
    const latitudeValue = data.latitude ?? "";
    const longitudeValue = data.longitude ?? "";

    // =========================
    // FETCH STATES
    // =========================

    useEffect(() => {
        let cancelled = false;

        const fetchStates = async () => {
            setLoadingStates(true);
            setLocationError("");

            try {
                const response = await getStatesApi();

                if (!cancelled) {
                    setStates(
                        Array.isArray(response) ? response : []
                    );
                }
            } catch (error) {
                if (!cancelled) {
                    console.error("Failed to fetch states:", error);
                    setLocationError("Failed to load states.");
                }
            } finally {
                if (!cancelled) {
                    setLoadingStates(false);
                }
            }
        };

        fetchStates();

        return () => {
            cancelled = true;
        };
    }, []);

    // =========================
    // NORMALIZE STATE TO ID
    // =========================

    useEffect(() => {
        if (!states.length || !data.state) return;

        // State already exists as an ID
        const existingId = states.find(
            (state) => String(state.id) === stateValue
        );

        if (existingId) return;

        // If backend returns state object or state name
        const stateName =
            typeof data.state === "object" && data.state !== null
                ? data.state.name
                : data.state;

        const matchedState = states.find(
            (state) =>
                state.name?.toLowerCase() ===
                String(stateName).toLowerCase()
        );

        if (matchedState) {
            update("state", String(matchedState.id));
        }
    }, [states, data.state]);

    // =========================
    // FETCH DISTRICT SUGGESTIONS
    // =========================

    useEffect(() => {
        const search = districtValue.trim();

        setDistrictSuggestions([]);

        if (!stateValue || search.length < 2) {
            setShowDistrictSuggestions(false);
            setLoadingDistricts(false);
            return;
        }

        let cancelled = false;

        const timer = setTimeout(async () => {
            setLoadingDistricts(true);

            try {
                const response = await getDistrictSuggestionsApi(
                    stateValue,
                    search
                );

                if (!cancelled) {
                    setDistrictSuggestions(
                        Array.isArray(response) ? response : []
                    );
                }
            } catch (error) {
                if (!cancelled) {
                    console.error(
                        "Failed to fetch district suggestions:",
                        error
                    );
                    setDistrictSuggestions([]);
                }
            } finally {
                if (!cancelled) {
                    setLoadingDistricts(false);
                }
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [stateValue, districtValue]);

    // =========================
    // FETCH CITY SUGGESTIONS
    // =========================

    useEffect(() => {
        const district = districtValue.trim();
        const search = cityValue.trim();

        setCitySuggestions([]);

        if (
            !stateValue ||
            district.length < 2 ||
            search.length < 2
        ) {
            setShowCitySuggestions(false);
            setLoadingCities(false);
            return;
        }

        let cancelled = false;

        const timer = setTimeout(async () => {
            setLoadingCities(true);

            try {
                const response = await getCitySuggestionsApi(
                    stateValue,
                    district,
                    search
                );

                if (!cancelled) {
                    setCitySuggestions(
                        Array.isArray(response) ? response : []
                    );
                }
            } catch (error) {
                if (!cancelled) {
                    console.error(
                        "Failed to fetch city suggestions:",
                        error
                    );
                    setCitySuggestions([]);
                }
            } finally {
                if (!cancelled) {
                    setLoadingCities(false);
                }
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [stateValue, districtValue, cityValue]);

    // =========================
    // HANDLERS
    // =========================

    const handleStateChange = (e) => {
        const stateId = e.target.value;

        update("state", stateId);
        update("district", "");
        update("city", "");

        setDistrictSuggestions([]);
        setCitySuggestions([]);

        setShowDistrictSuggestions(false);
        setShowCitySuggestions(false);
    };

    const handleDistrictChange = (e) => {
        update("district", e.target.value);
        update("city", "");

        setCitySuggestions([]);
        setShowCitySuggestions(false);
    };

    const handleCityChange = (e) => {
        update("city", e.target.value);
    };

    const selectDistrict = (district) => {
        update("district", district.name);
        update("city", "");

        setShowDistrictSuggestions(false);
        setCitySuggestions([]);
    };

    const selectCity = (city) => {
        update("city", city.name);
        setShowCitySuggestions(false);
    };

    // =========================
    // UI
    // =========================

    return (
        <div className="space-y-5">

            {/* STATE */}

            <FormField label="State / Union Territory" required>
                <select
                    value={stateValue}
                    onChange={handleStateChange}
                    disabled={loadingStates}
                    className={inputClass}
                >
                    <option value="">
                        {loadingStates
                            ? "Loading states..."
                            : "Select a state"}
                    </option>

                    {states.map((state) => (
                        <option
                            key={state.id}
                            value={String(state.id)}
                        >
                            {state.name}
                        </option>
                    ))}
                </select>
            </FormField>

            {/* DISTRICT */}

            <FormField label="District" required>
                <div className="relative">
                    <input
                        type="text"
                        maxLength={100}
                        value={districtValue}
                        onChange={handleDistrictChange}
                        onFocus={() => {
                            if (
                                stateValue &&
                                districtValue.trim().length >= 2
                            ) {
                                setShowDistrictSuggestions(true);
                            }
                        }}
                        disabled={!stateValue}
                        placeholder={
                            stateValue
                                ? "Search or enter district"
                                : "Select state first"
                        }
                        className={inputClass}
                    />

                    {loadingDistricts && (
                        <p className={helperClass}>
                            Searching districts...
                        </p>
                    )}

                    {showDistrictSuggestions &&
                        districtSuggestions.length > 0 && (
                            <SuggestionList>
                                {districtSuggestions.map(
                                    (district) => (
                                        <SuggestionItem
                                            key={district.id}
                                            onMouseDown={(e) =>
                                                e.preventDefault()
                                            }
                                            onClick={() =>
                                                selectDistrict(
                                                    district
                                                )
                                            }
                                        >
                                            {district.name}
                                        </SuggestionItem>
                                    )
                                )}
                            </SuggestionList>
                        )}
                </div>

                <p className={helperClass}>
                    Select a suggestion or enter a new district name.
                </p>
            </FormField>

            {/* CITY */}

            <FormField label="City" required>
                <div className="relative">
                    <input
                        type="text"
                        maxLength={100}
                        value={cityValue}
                        onChange={handleCityChange}
                        onFocus={() => {
                            if (
                                stateValue &&
                                districtValue.trim() &&
                                cityValue.trim().length >= 2
                            ) {
                                setShowCitySuggestions(true);
                            }
                        }}
                        disabled={
                            !stateValue ||
                            !districtValue.trim()
                        }
                        placeholder={
                            !stateValue
                                ? "Select state first"
                                : !districtValue.trim()
                                    ? "Enter district first"
                                    : "Search or enter city"
                        }
                        className={inputClass}
                    />

                    {loadingCities && (
                        <p className={helperClass}>
                            Searching cities...
                        </p>
                    )}

                    {showCitySuggestions &&
                        citySuggestions.length > 0 && (
                            <SuggestionList>
                                {citySuggestions.map((city) => (
                                    <SuggestionItem
                                        key={city.id}
                                        onMouseDown={(e) =>
                                            e.preventDefault()
                                        }
                                        onClick={() =>
                                            selectCity(city)
                                        }
                                    >
                                        {city.name}
                                    </SuggestionItem>
                                ))}
                            </SuggestionList>
                        )}
                </div>

                <p className={helperClass}>
                    Select a suggestion or enter a new city name.
                </p>
            </FormField>

            {/* LOCATION ERROR */}

            {locationError && (
                <p className="text-sm text-red-400">
                    {locationError}
                </p>
            )}

            {/* LOCALITY */}

            <FormField label="Locality" required>
                <input
                    type="text"
                    maxLength={150}
                    value={localityValue}
                    onChange={(e) =>
                        update("locality", e.target.value)
                    }
                    placeholder="Neighborhood or locality"
                    className={inputClass}
                />
            </FormField>

            {/* FULL ADDRESS */}

            <FormField label="Full Address" required>
                <textarea
                    maxLength={500}
                    value={addressValue}
                    onChange={(e) =>
                        update("full_address", e.target.value)
                    }
                    rows={3}
                    placeholder="Enter the complete property address"
                    className={inputClass}
                />
            </FormField>

            {/* PIN CODE */}

            <FormField label="PIN Code" required>
                <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinCodeValue}
                    onChange={(e) =>
                        update(
                            "pin_code",
                            e.target.value
                                .replace(/\D/g, "")
                                .slice(0, 6)
                        )
                    }
                    placeholder="6-digit PIN code"
                    className={inputClass}
                />
            </FormField>

            {/* COORDINATES */}

            <div className="space-y-4">
                <div>
                    <h3 className="text-sm font-medium text-[#dce7e2]">
                        Property Coordinates
                    </h3>

                    <p className="mt-1 text-xs leading-5 text-[#82938c]">
                        Enter the exact geographical coordinates
                        of your property.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                    {/* LATITUDE */}

                    <FormField label="Latitude" required>
                        <input
                            type="number"
                            step="any"
                            min="-90"
                            max="90"
                            value={latitudeValue}
                            onChange={(e) =>
                                update(
                                    "latitude",
                                    e.target.value
                                )
                            }
                            placeholder="e.g. 10.123456"
                            className={inputClass}
                        />
                    </FormField>

                    {/* LONGITUDE */}

                    <FormField label="Longitude" required>
                        <input
                            type="number"
                            step="any"
                            min="-180"
                            max="180"
                            value={longitudeValue}
                            onChange={(e) =>
                                update(
                                    "longitude",
                                    e.target.value
                                )
                            }
                            placeholder="e.g. 76.123456"
                            className={inputClass}
                        />
                    </FormField>
                </div>
            </div>
        </div>
    );
}

// =========================
// REUSABLE COMPONENTS
// =========================

function SuggestionList({ children }) {
    return (
        <div className="absolute z-20 mt-2 max-h-52 w-full overflow-y-auto rounded-xl border border-[#243832] bg-[#101d19] shadow-xl">
            {children}
        </div>
    );
}

function SuggestionItem({ children, onClick, onMouseDown }) {
    return (
        <button
            type="button"
            onMouseDown={onMouseDown}
            onClick={onClick}
            className="w-full px-4 py-3 text-left text-sm text-[#dce2dd] transition hover:bg-[#1c2925]"
        >
            {children}
        </button>
    );
}

// =========================
// STYLES
// =========================

const inputClass =
    "w-full rounded-xl bg-[#101d19] px-4 py-3 text-sm text-[#dce2dd] outline-none transition focus:ring-1 focus:ring-[#f38c3c]/50 placeholder:text-[#82938c] border border-[#243832] [&>option]:bg-[#101d19] disabled:cursor-not-allowed disabled:opacity-50";

const helperClass =
    "mt-2 text-xs text-[#82938c]";