
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMyPropertiesApi } from "../api/propertyApi"; // Adjust import path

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

function LocationIcon() {
    return (
        <svg
            className="h-4 w-4 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
        >
            <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
            <circle cx="12" cy="10" r="2.5" />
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

function StatusBadge({ property }) {
    const styles = {
        active: "bg-[#10251f] text-[#b4d4c8]",
        pending: "bg-[#30271a] text-[#ffb77d]",
        archived: "bg-[#202b27] text-[#a7b7b1]",
        revision: "bg-[#33221a] text-[#ffb77d]",
    };

    const dotStyles = {
        active: "bg-[#8ec8b4]",
        pending: "bg-[#ff9c51]",
        archived: "bg-[#85938d]",
        revision: "bg-[#ff9c51]",
    };

    return (
        <div
            className={`flex items-center gap-2 rounded-full px-3 py-1 text-[9px] font-semibold uppercase tracking-wide ${styles[property.status]}`}
        >
            <span
                className={`h-1.5 w-1.5 rounded-full ${dotStyles[property.status]}`}
            />
            {property.statusLabel}
        </div>
    );
}

function PropertyCard({ property, onEdit, onDetails }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                menuRef.current &&
                !menuRef.current.contains(event.target)
            ) {
                setMenuOpen(false);
            }
        };

        const handleEscape = (event) => {
            if (event.key === "Escape") {
                setMenuOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleEscape);

        return () => {
            document.removeEventListener(
                "mousedown",
                handleClickOutside
            );
            document.removeEventListener("keydown", handleEscape);
        };
    }, []);

    return (
        <article
            className={`group overflow-hidden rounded-[28px] border border-[#283b34] bg-[#11201b] transition-all duration-300 hover:-translate-y-1 hover:border-[#536c60] hover:shadow-xl ${property.status === "archived" ? "opacity-80" : ""
                }`}
        >
            {/* Image */}
            <div className="relative h-56 overflow-hidden sm:h-64">
                {property.image ? (
                    <img
                        src={property.image}
                        alt={property.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                ) : (
                    <div className="flex h-full items-center justify-center bg-[#1b2925] text-sm text-[#81938b]">
                        No image available
                    </div>
                )}

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#07110e] via-black/10 to-black/30" />

                <div className="absolute left-3 top-3 max-w-[75%]">
                    <StatusBadge property={property} />
                </div>

                <div className="absolute right-3 top-3 rounded-full bg-[#07110e]/90 px-3 py-1 text-[9px] font-semibold tracking-wider text-[#bdccc5] backdrop-blur">
                    #{property.id}
                </div>

                <div className="absolute bottom-3 left-3 flex items-center gap-2 text-xs text-[#c4d4cd]">
                    <span className="text-[#ffb77d]">
                        <LocationIcon />
                    </span>
                    <span className="line-clamp-1">
                        {property.location || "Location unavailable"}
                    </span>
                </div>
            </div>

            {/* Content */}
            <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                    <h2 className="min-h-[48px] text-base font-medium leading-6 text-[#dce7e2]">
                        {property.name}
                    </h2>

                    {/* Dropdown */}
                    <div className="relative shrink-0" ref={menuRef}>
                        <button
                            type="button"
                            onClick={() =>
                                setMenuOpen((prev) => !prev)
                            }
                            className="rounded-full p-1 text-[#a9b9b3] transition hover:bg-[#1a2924]"
                            aria-label="Property menu"
                            aria-expanded={menuOpen}
                        >
                            <svg
                                className="h-5 w-5"
                                viewBox="0 0 24 24"
                                fill="currentColor"
                            >
                                <circle cx="5" cy="12" r="1.5" />
                                <circle cx="12" cy="12" r="1.5" />
                                <circle cx="19" cy="12" r="1.5" />
                            </svg>
                        </button>

                        {menuOpen && (
                            <div className="absolute right-0 top-8 z-20 w-40 animate-[menuIn_150ms_ease-out] overflow-hidden rounded-2xl border border-[#263832] bg-[#101d19] shadow-xl">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        onEdit(property);
                                    }}
                                    className="w-full px-4 py-3 text-left text-sm text-[#cbd8d2] transition hover:bg-[#1a2924]"
                                >
                                    Edit property
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setMenuOpen(false)}
                                    className="w-full px-4 py-3 text-left text-sm text-[#cbd8d2] transition hover:bg-[#1a2924]"
                                >
                                    Manage property
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Statistics */}
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-[#15241f] px-3 py-4">
                    <div>
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#aabbb4]">
                            Rate
                        </p>

                        <p className="mt-1 text-sm font-medium text-[#ffb77d]">
                            ₹{property.price}
                            <span className="text-xs text-[#aabbb4]">
                                /night
                            </span>
                        </p>
                    </div>

                    <div>
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#aabbb4]">
                            Capacity
                        </p>

                        <p className="mt-1 text-sm text-[#dce7e2]">
                            {property.capacity} Guests
                        </p>
                    </div>

                    <div>
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#aabbb4]">
                            Rating
                        </p>

                        <p className="mt-1 text-sm text-[#b5d3c8]">
                            {property.rating
                                ? `${property.rating} ★`
                                : "No ratings"}
                        </p>
                    </div>
                </div>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => onEdit(property)}
                        className="rounded-full bg-[#192923] px-3 py-2 text-xs text-[#c6d3cd] transition hover:bg-[#22372e]"
                    >
                        Edit Property
                    </button>

                    <button
                        type="button"
                        onClick={() => onDetails(property)}
                        className="ml-auto text-xs font-medium text-[#ffb77d] transition hover:text-[#ffc493]"
                    >
                        Details ↗
                    </button>
                </div>

                {property.rejectionReason && (
                    <div className="mt-4 rounded-xl bg-[#33221a] p-3 text-xs text-[#ffb77d]">
                        <p className="font-semibold">
                            Revision required
                        </p>
                        <p className="mt-1">
                            {property.rejectionReason}
                        </p>
                    </div>
                )}

                {property.blockReason && (
                    <div className="mt-4 rounded-xl bg-[#33221a] p-3 text-xs text-[#ffb77d]">
                        <p className="font-semibold">
                            Property blocked
                        </p>
                        <p className="mt-1">
                            {property.blockReason}
                        </p>
                    </div>
                )}
            </div>
        </article>
    );
}

function PropertyListItem({ property, onEdit, onDetails }) {
    return (
        <article className="flex flex-col gap-4 overflow-hidden rounded-2xl border border-[#283b34] bg-[#11201b] p-4 transition-all duration-300 hover:border-[#536c60] sm:flex-row">
            {property.image ? (
                <img
                    src={property.image}
                    alt={property.name}
                    loading="lazy"
                    className="h-48 w-full rounded-xl object-cover sm:h-36 sm:w-48"
                />
            ) : (
                <div className="flex h-48 w-full items-center justify-center rounded-xl bg-[#1b2925] text-xs text-[#81938b] sm:h-36 sm:w-48">
                    No image
                </div>
            )}

            <div className="flex flex-1 flex-col justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge property={property} />

                        <span className="text-[10px] text-[#a9b9b3]">
                            #{property.id}
                        </span>
                    </div>

                    <h2 className="mt-3 text-lg font-medium text-[#dce7e2]">
                        {property.name}
                    </h2>

                    <p className="mt-2 flex items-center gap-2 text-sm text-[#a9b9b3]">
                        <span className="text-[#ffb77d]">
                            <LocationIcon />
                        </span>
                        {property.location}
                    </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex gap-6 text-sm">
                        <div>
                            <p className="text-[10px] uppercase text-[#a9b9b3]">
                                Rate
                            </p>
                            <p className="text-[#ffb77d]">
                                ₹{property.price}/night
                            </p>
                        </div>

                        <div>
                            <p className="text-[10px] uppercase text-[#a9b9b3]">
                                Capacity
                            </p>
                            <p className="text-[#dce7e2]">
                                {property.capacity} Guests
                            </p>
                        </div>
                    </div>

                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => onEdit(property)}
                            className="rounded-full bg-[#192923] px-4 py-2 text-xs text-[#c6d3cd] transition hover:bg-[#22372e]"
                        >
                            Edit
                        </button>

                        <button
                            type="button"
                            onClick={() => onDetails(property)}
                            className="rounded-full bg-[#192923] px-4 py-2 text-xs text-[#ffb77d] transition hover:bg-[#22372e]"
                        >
                            Details ↗
                        </button>
                    </div>
                </div>
            </div>
        </article>
    );
}

export default function MyPropertiesPage() {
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
        navigate(`/owner/properties/${property.id}/edit`);
    };

    const handleDetails = (property) => {
        // Replace this route with your property-details route when implemented.
        navigate(`/owner/properties/${property.id}`);
    };

    return (
        <div className="min-h-screen bg-black px-4 py-8 text-[#dce7e2] sm:px-6 lg:px-8">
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
                        <div className="flex flex-1 items-center gap-3 rounded-full bg-[#07110e] px-4 py-3">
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
                                className="flex-1 cursor-pointer appearance-none rounded-full bg-[#07110e] px-4 py-3 text-xs text-[#c5d4ce] outline-none lg:w-48 lg:flex-none"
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
                            <div className="flex items-center rounded-full bg-[#07110e] p-1">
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
