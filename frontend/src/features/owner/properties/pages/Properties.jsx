
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMyPropertiesApi, reapplyPropertyApi } from "../api/propertyApi"; // Adjust import path
import PropertyCard from "../components/my-properties/PropertyCard";
import PropertyListItem from "../components/my-properties/PropertyListItem";
const filters = [
    { label: "All Status", value: "all" },
    { label: "Active", value: "active" },
    { label: "Pending Review", value: "pending" },
    { label: "Needs Revision", value: "revision" },
    { label: "Inactive", value: "archived" },
];
function getPropertyStatus(property) {
    if (property.is_blocked) {
        return {
            key: "archived",
            label: "Blocked",
        };
    }

    if (property.approval_status === "PENDING") {
        return {
            key: "pending",
            label: "Pending Review",
        };
    }

    if (property.approval_status === "REJECTED") {
        return {
            key: "revision",
            label: "Rejected",
        };
    }

    if (
        property.approval_status === "APPROVED" &&
        property.operational_status === "ACTIVE"
    ) {
        return {
            key: "active",
            label: "Active / Approved",
        };
    }

    return {
        key: "archived",
        label: "Inactive",
    };
}

function getCoverImage(property) {
    const cover = property.photos?.find((photo) => photo.is_cover);

    return cover?.url || property.photos?.[0]?.url || null;
}

function getLocation(property) {
    return [
        property.locality,
        property.city_name,
        property.district_name,
    ]
        .filter(Boolean)
        .join(", ");
}

function formatPrice(priceInPaise) {
    return new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 0,
    }).format((priceInPaise || 0) / 100);
}

function SearchIcon() {
    return (
        <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
        >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
        </svg>
    );
}


function GridIcon() {
    return (
        <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
        >
            <rect x="4" y="4" width="6" height="6" rx="1" />
            <rect x="14" y="4" width="6" height="6" rx="1" />
            <rect x="4" y="14" width="6" height="6" rx="1" />
            <rect x="14" y="14" width="6" height="6" rx="1" />
        </svg>
    );
}

function ListIcon() {
    return (
        <svg
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
        >
            <rect x="4" y="4" width="16" height="16" rx="2" />
            <path d="M9 4v16M12 8h5M12 12h5M12 16h5" />
        </svg>
    );
}






export default function MyPropertiesPage() {
    const [reapplyingId, setReapplyingId] = useState(null);
    const [search, setSearch] = useState("");
    const [activeFilter, setActiveFilter] = useState("all");
    const [sortBy, setSortBy] = useState("newest");
    const [view, setView] = useState("grid");

    const [properties, setProperties] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const navigate = useNavigate();

    // Fetch properties
    useEffect(() => {
        let cancelled = false;

        const fetchProperties = async () => {
            try {
                setLoading(true);
                setError("");

                const data = await getMyPropertiesApi();

                if (!cancelled) {
                    setProperties(
                        Array.isArray(data) ? data : data.results || []
                    );
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.response?.data?.message ||
                        err.response?.data?.error?.message ||
                        "Unable to load your properties. Please try again."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        fetchProperties();

        return () => {
            cancelled = true;
        };
    }, []);

    // Normalize backend data for UI
    const normalizedProperties = useMemo(() => {
        return properties.map((property) => {
            const status = getPropertyStatus(property);

            return {
                ...property,
                name: property.title,
                location: getLocation(property),
                price: formatPrice(
                    property.price_per_night_paise
                ),
                capacity: property.max_guests,
                image: getCoverImage(property),
                status: status.key,
                statusLabel: status.label,
                rating: property.avg_rating,
                rejectionReason: property.rejection_reason,
                blockReason: property.block_reason,
            };
        });
    }, [properties]);

    // Counts
    const statusCounts = useMemo(() => {
        return {
            all: normalizedProperties.length,
            active: normalizedProperties.filter(
                (p) => p.status === "active"
            ).length,
            pending: normalizedProperties.filter(
                (p) => p.status === "pending"
            ).length,
            revision: normalizedProperties.filter(
                (p) => p.status === "revision"
            ).length,
            archived: normalizedProperties.filter(
                (p) => p.status === "archived"
            ).length,
        };
    }, [normalizedProperties]);

    // Search, filter and sort
    const filteredProperties = useMemo(() => {
        let result = [...normalizedProperties];

        if (activeFilter !== "all") {
            result = result.filter(
                (property) => property.status === activeFilter
            );
        }

        const searchValue = search.trim().toLowerCase();

        if (searchValue) {
            result = result.filter((property) => {
                const searchable = [
                    property.name,
                    property.location,
                    String(property.id),
                    property.full_address,
                ]
                    .filter(Boolean)
                    .join(" ")
                    .toLowerCase();

                return searchable.includes(searchValue);
            });
        }

        if (sortBy === "price-high") {
            result.sort(
                (a, b) =>
                    b.price_per_night_paise -
                    a.price_per_night_paise
            );
        } else if (sortBy === "price-low") {
            result.sort(
                (a, b) =>
                    a.price_per_night_paise -
                    b.price_per_night_paise
            );
        } else if (sortBy === "name") {
            result.sort((a, b) =>
                a.name.localeCompare(b.name)
            );
        } else {
            result.sort(
                (a, b) =>
                    new Date(b.created_at) -
                    new Date(a.created_at)
            );
        }

        return result;
    }, [normalizedProperties, search, activeFilter, sortBy]);

    const handleEdit = (property) => {
        // Replace this route with your edit-property route when implemented.
        navigate(`/update/property/${property.id}`);
    };
    const handleReapply = async (property) => {
        try {
            setReapplyingId(property.id);

            const response = await reapplyPropertyApi(property.id);

            // Update property locally after successful reapplication
            setProperties((prev) =>
                prev.map((item) =>
                    item.id === property.id
                        ? {
                            ...item,
                            approval_status: "PENDING",
                            rejection_reason: null,
                        }
                        : item
                )
            );

            console.log("Reapply successful:", response.data);
        } catch (err) {
            const errorData = err.response?.data;

            console.error("Reapply failed:", errorData || err);

            const errorMessage =
                errorData?.error?.message ||
                errorData?.message ||
                errorData?.detail ||
                (typeof errorData === "string" ? errorData : null) ||
                "Unable to resubmit property. Please try again.";

            alert(errorMessage);
        } finally {
            setReapplyingId(null);
        }
    };
    const handleDetails = (property) => {
        // Replace this route with your property-details route when implemented.
        navigate(`/owner/properties/${property.id}`);
    };

    return (
        <div className="min-h-screen bg-[#0B1411] px-4 py-8 text-[#DCE7E2] sm:px-6 lg:px-8">
            <div className="mx-auto max-w-[1600px] space-y-8">
                {/* Header */}
                <header className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <div className="mb-2 flex flex-wrap items-center gap-3">
                            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                                My Properties
                            </h1>

                            <span className="rounded-full bg-[#1b2925] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#ffad76]">
                                {properties.length} Properties
                            </span>
                        </div>

                        <p className="max-w-xl text-sm leading-6 text-[#a9c0b8]">
                            Manage your properties, monitor listing
                            status, update pricing, and manage
                            your rental listings.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() =>
                            navigate("/owner/add-property")
                        }
                        className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#ffb77d] px-6 py-3 text-sm font-medium text-[#302017] transition-all duration-200 hover:bg-[#ffc493] hover:shadow-[0_0_25px_rgba(255,183,125,0.18)] active:scale-95"
                    >
                        <span className="text-lg">+</span>
                        Add New Property
                    </button>
                </header>

                {/* Toolbar */}
                <section className="rounded-3xl border border-[#253631] bg-[#101d19] p-4">
                    <div className="flex flex-col gap-3 lg:flex-row">
                        {/* Search */}
                        <div className="flex flex-1 items-center gap-3 rounded-full bg-[#09120f] px-4 py-3">
                            <span className="text-[#a5b8b0]">
                                <SearchIcon />
                            </span>

                            <input
                                value={search}
                                onChange={(e) =>
                                    setSearch(e.target.value)
                                }
                                placeholder="Search properties..."
                                className="w-full bg-transparent text-sm text-[#dce7e2] outline-none placeholder:text-[#82938c]"
                            />
                        </div>

                        {/* Sort and View */}
                        <div className="flex gap-2">
                            <select
                                value={sortBy}
                                onChange={(e) =>
                                    setSortBy(e.target.value)
                                }
                                className="flex-1 cursor-pointer appearance-none rounded-full bg-[#09120f] px-4 py-3 text-xs text-[#c5d4ce] outline-none lg:w-48 lg:flex-none"
                            >
                                <option value="newest">
                                    Recently Added
                                </option>
                                <option value="price-high">
                                    Price: High to Low
                                </option>
                                <option value="price-low">
                                    Price: Low to High
                                </option>
                                <option value="name">
                                    Name
                                </option>
                            </select>

                            {/* View */}
                            <div className="flex items-center rounded-full bg-[#09120f] p-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setView("grid")
                                    }
                                    aria-label="Grid view"
                                    className={`rounded-full p-2 transition-all duration-200 ${view === "grid"
                                        ? "bg-[#1b2925] text-[#ffb77d]"
                                        : "text-[#a9b9b3] hover:bg-[#1a2924]"
                                        }`}
                                >
                                    <GridIcon />
                                </button>

                                <button
                                    type="button"
                                    onClick={() =>
                                        setView("list")
                                    }
                                    aria-label="List view"
                                    className={`rounded-full p-2 transition-all duration-200 ${view === "list"
                                        ? "bg-[#1b2925] text-[#ffb77d]"
                                        : "text-[#a9b9b3] hover:bg-[#1a2924]"
                                        }`}
                                >
                                    <ListIcon />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Filters */}
                    <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                        {filters.map((filter) => (
                            <button
                                type="button"
                                key={filter.value}
                                onClick={() =>
                                    setActiveFilter(
                                        filter.value
                                    )
                                }
                                className={`shrink-0 rounded-full px-4 py-2 text-[10px] font-semibold uppercase tracking-wide transition-all duration-200 ${activeFilter === filter.value
                                    ? "bg-[#1d302a] text-[#ffb77d]"
                                    : "text-[#a9b9b3] hover:bg-[#1a2924]"
                                    }`}
                            >
                                {filter.label} (
                                {statusCounts[filter.value]})
                            </button>
                        ))}
                    </div>
                </section>

                {/* Loading */}
                {loading && (
                    <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                        {[1, 2, 3].map((item) => (
                            <div
                                key={item}
                                className="animate-pulse overflow-hidden rounded-[28px] border border-[#283b34] bg-[#11201b]"
                            >
                                <div className="h-56 bg-[#1b2925]" />

                                <div className="space-y-4 p-5">
                                    <div className="h-4 w-3/4 rounded bg-[#1b2925]" />
                                    <div className="h-16 rounded-2xl bg-[#15241f]" />
                                    <div className="h-8 w-1/2 rounded-full bg-[#1b2925]" />
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {/* Error */}
                {!loading && error && (
                    <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-[#4b3025] bg-[#101d19] px-6 text-center">
                        <p className="text-sm text-[#ffb77d]">
                            {error}
                        </p>

                        <button
                            type="button"
                            onClick={() =>
                                window.location.reload()
                            }
                            className="mt-4 rounded-full bg-[#192923] px-4 py-2 text-xs text-[#ffb77d] transition hover:bg-[#22372e]"
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* Properties */}
                {!loading && !error && (
                    <>
                        {filteredProperties.length > 0 ? (
                            view === "grid" ? (
                                <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                                    {filteredProperties.map(
                                        (property) => (
                                            <PropertyCard
                                                key={property.id}
                                                property={property}
                                                onEdit={handleEdit}
                                                onDetails={handleDetails}
                                                onReapply={handleReapply}
                                                reapplying={reapplyingId === property.idx}
                                            />
                                        )
                                    )}
                                </section>
                            ) : (
                                <section className="flex flex-col gap-4">
                                    {filteredProperties.map(
                                        (property) => (
                                            <PropertyListItem
                                                key={property.id}
                                                property={property}
                                                onEdit={handleEdit}
                                                onDetails={handleDetails}
                                            />
                                        )
                                    )}
                                </section>
                            )
                        ) : (
                            <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-[#283b34] bg-[#101d19] px-6 text-center">
                                <SearchIcon />

                                <h2 className="mt-4 text-lg font-medium">
                                    {properties.length === 0
                                        ? "No properties yet"
                                        : "No properties found"}
                                </h2>

                                <p className="mt-2 text-sm text-[#a9b9b3]">
                                    {properties.length === 0
                                        ? "Start by adding your first property."
                                        : "Try adjusting your search or selected filter."}
                                </p>

                                {properties.length === 0 ? (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            navigate(
                                                "/owner/add-property"
                                            )
                                        }
                                        className="mt-4 rounded-full bg-[#ffb77d] px-4 py-2 text-xs text-[#302017] transition hover:bg-[#ffc493]"
                                    >
                                        Add Property
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearch("");
                                            setActiveFilter(
                                                "all"
                                            );
                                        }}
                                        className="mt-4 rounded-full bg-[#192923] px-4 py-2 text-xs text-[#ffb77d] transition hover:bg-[#22372e]"
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
