import { useEffect, useState } from "react";
import FormField from "./shared/FormField";

import {
    getStatesApi,
    getDistrictSuggestionsApi,
    getCitySuggestionsApi,
} from "../../api/propertyApi";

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
    // FETCH STATES
    // =========================

    useEffect(() => {
        const fetchStates = async () => {
            setLoadingStates(true);
            setLocationError("");

            try {
                const response = await getStatesApi();
                setStates(response);
            } catch (error) {
                console.error("Failed to fetch states:", error);
                setLocationError("Failed to load states.");
            } finally {
                setLoadingStates(false);
            }
        };

        fetchStates();
    }, []);

    // =========================
    // FETCH DISTRICT SUGGESTIONS
    // =========================

    useEffect(() => {
        const stateId = data.state;
        const search = data.district?.trim();

        setDistrictSuggestions([]);

        if (!stateId || !search || search.length < 2) {
            setShowDistrictSuggestions(false);
            return;
        }

        let cancelled = false;

        const timer = setTimeout(async () => {
            setLoadingDistricts(true);

            try {
                const response = await getDistrictSuggestionsApi(
                    stateId,
                    search
                );

                if (!cancelled) {
                    setDistrictSuggestions(response);
                    setShowDistrictSuggestions(true);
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
    }, [data.state, data.district]);

    // =========================
    // FETCH CITY SUGGESTIONS
    // =========================

    useEffect(() => {
        const stateId = data.state;
        const district = data.district?.trim();
        const search = data.city?.trim();

        setCitySuggestions([]);

        if (
            !stateId ||
            !district ||
            district.length < 2 ||
            !search ||
            search.length < 2
        ) {
            setShowCitySuggestions(false);
            return;
        }

        let cancelled = false;

        const timer = setTimeout(async () => {
            setLoadingCities(true);

            try {
                const response = await getCitySuggestionsApi(
                    stateId,
                    district,
                    search
                );

                if (!cancelled) {
                    setCitySuggestions(response);
                    setShowCitySuggestions(true);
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
    }, [data.state, data.district, data.city]);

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
                    value={data.state}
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
                            value={state.id}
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
                        value={data.district}
                        onChange={handleDistrictChange}
                        onFocus={() => {
                            if (
                                data.state &&
                                data.district?.trim().length >= 2
                            ) {
                                setShowDistrictSuggestions(true);
                            }
                        }}
                        onBlur={() => {
                            setTimeout(() => {
                                setShowDistrictSuggestions(false);
                            }, 150);
                        }}
                        disabled={!data.state}
                        placeholder={
                            data.state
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
                                {districtSuggestions.map((district) => (
                                    <SuggestionItem
                                        key={district.id}
                                        onClick={() =>
                                            selectDistrict(district)
                                        }
                                    >
                                        {district.name}
                                    </SuggestionItem>
                                ))}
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
                        value={data.city}
                        onChange={handleCityChange}
                        onFocus={() => {
                            if (
                                data.state &&
                                data.district?.trim() &&
                                data.city?.trim().length >= 2
                            ) {
                                setShowCitySuggestions(true);
                            }
                        }}
                        onBlur={() => {
                            setTimeout(() => {
                                setShowCitySuggestions(false);
                            }, 150);
                        }}
                        disabled={!data.state || !data.district.trim()}
                        placeholder={
                            !data.state
                                ? "Select state first"
                                : !data.district.trim()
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
                    value={data.locality}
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
                    value={data.full_address}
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
                    value={data.pin_code}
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
                            value={data.latitude}
                            onChange={(e) =>
                                update("latitude", e.target.value)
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
                            value={data.longitude}
                            onChange={(e) =>
                                update("longitude", e.target.value)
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

function SuggestionItem({ children, onClick }) {
    return (
        <button
            type="button"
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