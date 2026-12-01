
import { useEffect, useRef, useState } from "react";
import FormField from "./shared/FormField";
import { getAmenitySuggestionsApi } from "../../api/getAmenitySuggestionApi";

function normalizeAmenityName(value) {
    let name = value;

    // Handle nested JSON-stringified values
    for (let i = 0; i < 5; i++) {
        if (typeof name !== "string") break;

        const trimmed = name.trim();

        if (!trimmed) return "";

        try {
            const parsed = JSON.parse(trimmed);

            if (typeof parsed === "string") {
                name = parsed;
                continue;
            }

            if (Array.isArray(parsed)) {
                name = parsed.length === 1 ? parsed[0] : parsed.join(", ");
                continue;
            }

            break;
        } catch {
            break;
        }
    }

    return typeof name === "string" ? name.trim() : String(name ?? "").trim();
}

export default function StepAmenities({ data, update }) {
    const [search, setSearch] = useState("");
    const [suggestions, setSuggestions] = useState([]);
    const [loading, setLoading] = useState(false);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [error, setError] = useState("");

    const wrapperRef = useRef(null);

    const selectedAmenities = (data.amenities || [])
        .map(normalizeAmenityName)
        .filter(Boolean);

    // Fetch suggestions with debounce
    useEffect(() => {
        const query = search.trim();

        if (query.length < 2) {
            setSuggestions([]);
            setLoading(false);
            return;
        }

        let cancelled = false;

        const timeout = setTimeout(async () => {
            try {
                setLoading(true);
                setError("");

                const response = await getAmenitySuggestionsApi(query);

                const rawResults = Array.isArray(response)
                    ? response
                    : response?.results ??
                    response?.data?.results ??
                    response?.data ??
                    [];

                const normalizedResults = rawResults
                    .map((item) => {
                        const name = normalizeAmenityName(
                            typeof item === "string"
                                ? item
                                : item?.name
                        );

                        return {
                            id: item?.id ?? name,
                            name,
                        };
                    })
                    .filter((item) => item.name);

                // Deduplicate by normalized name
                const uniqueResults = [];
                const seen = new Set();

                normalizedResults.forEach((item) => {
                    const key = item.name.toLowerCase();

                    if (!seen.has(key)) {
                        seen.add(key);
                        uniqueResults.push(item);
                    }
                });

                if (!cancelled) {
                    setSuggestions(uniqueResults);
                }
            } catch (err) {
                if (!cancelled) {
                    console.error("Amenity search failed:", err);
                    setSuggestions([]);
                    setError("Unable to load amenity suggestions.");
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        }, 300);

        return () => {
            cancelled = true;
            clearTimeout(timeout);
        };
    }, [search]);

    // Close suggestions when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                wrapperRef.current &&
                !wrapperRef.current.contains(event.target)
            ) {
                setShowSuggestions(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    const isSelected = (name) =>
        selectedAmenities.some(
            (item) => item.toLowerCase() === name.toLowerCase()
        );

    const addAmenity = (name) => {
        const normalizedName = normalizeAmenityName(name);

        if (!normalizedName || isSelected(normalizedName)) return;

        update("amenities", [...selectedAmenities, normalizedName]);

        setSearch("");
        setSuggestions([]);
        setShowSuggestions(false);
        setError("");
    };

    const removeAmenity = (name) => {
        update(
            "amenities",
            selectedAmenities.filter(
                (item) => item.toLowerCase() !== name.toLowerCase()
            )
        );
    };

    const exactMatchExists = suggestions.some(
        (item) =>
            item.name.toLowerCase() === search.trim().toLowerCase()
    );

    const canCreate =
        search.trim().length > 0 &&
        !isSelected(search.trim()) &&
        !exactMatchExists;

    return (
        <div className="space-y-6">
            <FormField label="Property Amenities">
                <p className="mb-3 text-xs text-[#a9b9b3]">
                    Search existing amenities or add a new one.
                </p>

                <div ref={wrapperRef} className="relative">
                    <input
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            setShowSuggestions(true);
                        }}
                        onFocus={() => setShowSuggestions(true)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter") {
                                e.preventDefault();

                                if (canCreate) {
                                    addAmenity(search);
                                }
                            }
                        }}
                        placeholder="Search amenities..."
                        className={inputClass}
                    />

                    {showSuggestions && search.trim().length >= 2 && (
                        <div className="absolute z-20 mt-2 max-h-60 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#101d19] shadow-xl">
                            {loading && (
                                <div className="px-4 py-3 text-sm text-[#a9b9b3]">
                                    Searching...
                                </div>
                            )}

                            {!loading &&
                                suggestions.map((amenity) => {
                                    const selected = isSelected(amenity.name);

                                    return (
                                        <button
                                            key={amenity.id}
                                            type="button"
                                            disabled={selected}
                                            onMouseDown={(e) =>
                                                e.preventDefault()
                                            }
                                            onClick={() =>
                                                addAmenity(amenity.name)
                                            }
                                            className={`flex w-full items-center justify-between px-4 py-3 text-left text-sm transition ${selected
                                                    ? "cursor-not-allowed text-[#82938c]"
                                                    : "text-[#dce7e2] hover:bg-[#1c2925]"
                                                }`}
                                        >
                                            <span>{amenity.name}</span>

                                            {selected && (
                                                <span className="text-xs">
                                                    Selected
                                                </span>
                                            )}
                                        </button>
                                    );
                                })}

                            {!loading &&
                                suggestions.length === 0 &&
                                !error && (
                                    <div className="px-4 py-3 text-sm text-[#a9b9b3]">
                                        No existing amenities found.
                                    </div>
                                )}

                            {error && (
                                <div className="px-4 py-3 text-sm text-red-300">
                                    {error}
                                </div>
                            )}

                            {canCreate && !loading && (
                                <button
                                    type="button"
                                    onMouseDown={(e) =>
                                        e.preventDefault()
                                    }
                                    onClick={() => addAmenity(search)}
                                    className="flex w-full items-center gap-2 border-t border-white/5 px-4 py-3 text-left text-sm text-[#ffb77d] transition hover:bg-[#1c2925]"
                                >
                                    <span className="text-lg">+</span>
                                    <span>
                                        Add "{search.trim()}"
                                    </span>
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </FormField>

            {/* Selected Amenities */}
            <div>
                <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-medium text-[#dce7e2]">
                        Selected Amenities
                    </p>

                    <span className="text-xs text-[#82938c]">
                        {selectedAmenities.length} selected
                    </span>
                </div>

                {selectedAmenities.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-[#82938c]">
                        No amenities selected yet.
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {selectedAmenities.map((name) => (
                            <button
                                key={name}
                                type="button"
                                onClick={() => removeAmenity(name)}
                                className="flex items-center gap-2 rounded-full bg-[#f38c3c]/15 px-3 py-2 text-xs text-[#ffb77d] transition hover:bg-[#f38c3c]/25"
                            >
                                {name}
                                <span>×</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

const inputClass =
    "w-full rounded-xl bg-[#101d19] px-4 py-3 text-sm text-[#dce7e2] outline-none focus:ring-1 focus:ring-[#f38c3c]/50 placeholder:text-[#82938c]";
