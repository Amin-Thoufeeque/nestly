
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

const propertiesData = [
    {
        id: 1,
        name: "The Obsidian Cliff House",
        reference: "REF-CA-880",
        location: "Big Sur Coastline, California",
        price: 850,
        capacity: 4,
        occupancy: 88,
        status: "active",
        statusLabel: "Active / Approved",
        image:
            "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=80",
    },
    {
        id: 2,
        name: "Terra Sol Sanctuary & Courtyard",
        reference: "REF-NO-412",
        location: "Hemsedal Ridge, Norway",
        price: 820,
        capacity: 6,
        occupancy: 94,
        status: "active",
        statusLabel: "Active / Approved",
        image:
            "https://images.unsplash.com/photo-1449158743715-0a90ebb6d2d8?auto=format&fit=crop&w=1200&q=80",
    },
    {
        id: 3,
        name: "Aurland Fjord Glass Haven",
        reference: "REF-NO-709",
        location: "Aurland Fjord, Western Norway",
        price: 950,
        capacity: 2,
        occupancy: 91,
        status: "active",
        statusLabel: "Active / Approved",
        image:
            "https://images.unsplash.com/photo-1510798831971-661eb04b3739?auto=format&fit=crop&w=1200&q=80",
    },
    {
        id: 4,
        name: "Sarek Alpine Stargazing Dome",
        reference: "REV-SE-103",
        location: "Sarek National Park, Lapland",
        price: 730,
        capacity: 2,
        submitted: "Oct 24",
        status: "pending",
        statusLabel: "Acoustic & Curatorial Audit",
        image:
            "https://images.unsplash.com/photo-1533387520709-752d83f4f2e3?auto=format&fit=crop&w=1200&q=80",
    },
    {
        id: 5,
        name: "Vindur Whispering Pines A-Frame",
        reference: "ARC-SE-055",
        location: "Dalarna Highland Woods, Sweden",
        price: 410,
        capacity: 4,
        status: "archived",
        statusLabel: "Archived / Seasonal Pause",
        image:
            "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=80",
    },
];

const filters = [
    { label: "All Status", value: "all" },
    { label: "Active / Approved", value: "active" },
    { label: "Pending Review", value: "pending" },
    { label: "Needs Revision", value: "revision" },
    { label: "Archived", value: "archived" },
];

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
            className={`flex items-center gap-2 rounded-full px-3 py-1 text-[9px] font-semibold uppercase tracking-wide backdrop-blur-md ${styles[property.status]}`}
        >
            <span
                className={`h-1.5 w-1.5 rounded-full ${dotStyles[property.status]}`}
            />
            {property.statusLabel}
        </div>
    );
}

function PropertyCard({ property }) {
    const [menuOpen, setMenuOpen] = useState(false);

    return (
        <article
            className={`group overflow-hidden rounded-[28px] border border-[#283b34] bg-[#11201b] transition duration-300 hover:border-[#536c60] ${property.status === "archived" ? "opacity-80" : ""
                }`}
        >
            {/* Property image */}
            <div className="relative h-56 sm:h-64">
                <img
                    src={property.image}
                    alt={property.name}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-[#07110e] via-black/10 to-black/30" />

                {/* Status */}
                <div className="absolute left-3 top-3 max-w-[75%]">
                    <StatusBadge property={property} />
                </div>

                {/* Reference */}
                <div className="absolute right-3 top-3 rounded-full bg-[#07110e]/90 px-3 py-1 text-[9px] font-semibold tracking-wider text-[#bdccc5] backdrop-blur">
                    {property.reference}
                </div>

                {/* Location */}
                <div className="absolute bottom-3 left-3 flex items-center gap-2 text-xs text-[#c4d4cd]">
                    <span className="text-[#ffb77d]">
                        <LocationIcon />
                    </span>
                    <span>{property.location}</span>
                </div>
            </div>

            {/* Content */}
            <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                    <h2 className="min-h-[48px] text-base font-medium leading-6 text-[#dce7e2]">
                        {property.name}
                    </h2>

                    {/* Dropdown */}
                    <div className="relative shrink-0">
                        <button
                            onClick={() => setMenuOpen((prev) => !prev)}
                            className="rounded-full p-1 text-[#a9b9b3] hover:bg-[#1a2924]"
                            aria-label="Property menu"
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
                            <div className="absolute right-0 top-8 z-20 w-40 overflow-hidden rounded-2xl border border-[#263832] bg-[#101d19] shadow-xl">
                                <button
                                    onClick={() => setMenuOpen(false)}
                                    className="w-full px-4 py-3 text-left text-sm text-[#cbd8d2] hover:bg-[#1a2924]"
                                >
                                    Edit property
                                </button>
                                <button
                                    onClick={() => setMenuOpen(false)}
                                    className="w-full px-4 py-3 text-left text-sm text-[#cbd8d2] hover:bg-[#1a2924]"
                                >
                                    Block property
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Property statistics */}
                <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-[#15241f] px-3 py-4">
                    <div>
                        <p className="text-[9px] font-semibold uppercase tracking-wider text-[#aabbb4]">
                            {property.status === "archived"
                                ? "Prior Rate"
                                : property.status === "pending"
                                    ? "Proposed"
                                    : "Rate"}
                        </p>
                        <p className="mt-1 text-sm font-medium text-[#ffb77d]">
                            ₹{property.price}
                            <span className="text-xs text-[#aabbb4]">/nt</span>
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
                            {property.status === "active"
                                ? "Occ. Rate"
                                : property.status === "pending"
                                    ? "Submitted"
                                    : "Status"}
                        </p>

                        <p className="mt-1 text-sm text-[#b5d3c8]">
                            {property.status === "active"
                                ? `${property.occupancy}%`
                                : property.status === "pending"
                                    ? property.submitted
                                    : "Hibernating"}
                        </p>
                    </div>
                </div>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                    {property.status === "active" && (
                        <>
                            <button className="rounded-full bg-[#192923] px-3 py-2 text-xs text-[#c6d3cd] transition hover:bg-[#22372e]">
                                Edit Property
                            </button>

                            <button className="rounded-full bg-[#192923] px-3 py-2 text-xs text-[#c6d3cd] transition hover:bg-[#22372e]">
                                Calendar
                            </button>

                            <button className="ml-auto text-xs font-medium text-[#ffb77d] hover:text-[#ffc493]">
                                Details ↗
                            </button>
                        </>
                    )}

                    {property.status === "pending" && (
                        <>
                            <button className="rounded-full bg-[#192923] px-3 py-2 text-xs text-[#ffb77d] transition hover:bg-[#22372e]">
                                Review Submission
                            </button>

                            <button className="rounded-full bg-[#192923] px-3 py-2 text-xs text-[#c6d3cd] transition hover:bg-[#22372e]">
                                Edit Draft
                            </button>

                            <button className="ml-auto text-xs font-medium text-[#ffb77d] hover:text-[#ffc493]">
                                Status ↗
                            </button>
                        </>
                    )}

                    {property.status === "archived" && (
                        <>
                            <button className="rounded-full bg-[#192923] px-3 py-2 text-xs text-[#ffb77d] transition hover:bg-[#22372e]">
                                Reactivate Listing
                            </button>

                            <button className="rounded-full bg-[#192923] px-3 py-2 text-xs text-[#c6d3cd] transition hover:bg-[#22372e]">
                                Edit Details
                            </button>

                            <button className="ml-auto text-xs text-[#c6d3cd]">
                                Logs ↺
                            </button>
                        </>
                    )}
                </div>
            </div>
        </article>
    );
}

function PropertyListItem({ property }) {
    return (
        <article className="flex flex-col gap-4 overflow-hidden rounded-2xl border border-[#283b34] bg-[#11201b] p-4 sm:flex-row">
            <img
                src={property.image}
                alt={property.name}
                loading="lazy"
                className="h-48 w-full rounded-xl object-cover sm:h-36 sm:w-48"
            />

            <div className="flex flex-1 flex-col justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge property={property} />
                        <span className="text-[10px] text-[#a9b9b3]">
                            {property.reference}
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
                                ₹{property.price}/nt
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
                        <button className="rounded-full bg-[#192923] px-4 py-2 text-xs text-[#c6d3cd] hover:bg-[#22372e]">
                            Edit
                        </button>
                        <button className="rounded-full bg-[#192923] px-4 py-2 text-xs text-[#ffb77d] hover:bg-[#22372e]">
                            Details ↗
                        </button>
                    </div>
                </div>
            </div>
        </article>
    );
}

function SanctuaryStandards() {
    return (
        <div className="flex flex-col gap-4 rounded-3xl border border-[#283b34] bg-[#07110e] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#23433a] text-[#b4d4c8]">
                    <svg
                        className="h-6 w-6"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.7"
                    >
                        <path d="M12 3 4.5 6v5.5c0 4.8 3.1 8 7.5 9.5 4.4-1.5 7.5-4.7 7.5-9.5V6L12 3Z" />
                        <path d="m9 12 2 2 4-4" />
                    </svg>
                </div>

                <div>
                    <h3 className="text-sm font-medium text-[#dce7e2]">
                        Nestly Sanctuary Standards & Acoustic Quiet Pledge
                    </h3>

                    <p className="mt-1 text-xs leading-5 text-[#a9b9b3]">
                        All cataloged properties undergo bi-annual decibel
                        baseline calibrations (strict 0 dB civil disturbance
                        threshold) and passive architecture audits.
                    </p>
                </div>
            </div>

            <button className="shrink-0 text-left text-[10px] font-semibold uppercase tracking-wider text-[#b4d4c8] transition hover:text-[#ffb77d] sm:text-right">
                Auditing Guidelines →
            </button>
        </div>
    );
}

export default function MyPropertiesPage() {
    const [search, setSearch] = useState("");
    const [activeFilter, setActiveFilter] = useState("all");
    const [sortBy, setSortBy] = useState("newest");
    const [view, setView] = useState("grid");
    const navigate = useNavigate();
    const filteredProperties = useMemo(() => {
        let result = [...propertiesData];

        // Status filtering
        if (activeFilter !== "all") {
            result = result.filter(
                (property) => property.status === activeFilter
            );
        }

        // Search
        const searchValue = search.trim().toLowerCase();

        if (searchValue) {
            result = result.filter(
                (property) =>
                    property.name.toLowerCase().includes(searchValue) ||
                    property.location.toLowerCase().includes(searchValue) ||
                    property.reference.toLowerCase().includes(searchValue)
            );
        }

        // Sorting
        if (sortBy === "price-high") {
            result.sort((a, b) => b.price - a.price);
        } else if (sortBy === "price-low") {
            result.sort((a, b) => a.price - b.price);
        } else if (sortBy === "name") {
            result.sort((a, b) => a.name.localeCompare(b.name));
        }

        return result;
    }, [search, activeFilter, sortBy]);

    const statusCounts = {
        all: propertiesData.length,
        active: propertiesData.filter((p) => p.status === "active").length,
        pending: propertiesData.filter((p) => p.status === "pending").length,
        revision: propertiesData.filter((p) => p.status === "revision").length,
        archived: propertiesData.filter((p) => p.status === "archived").length,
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
                                {propertiesData.length} Sanctuaries Listed
                            </span>
                        </div>

                        <p className="max-w-xl text-sm leading-6 text-[#a9c0b8]">
                            Manage your architectural retreats, adjust seasonal
                            availability, calibrate dynamic nocturnal pricing,
                            and submit new wilderness estates to the Sanctuary
                            Council.
                        </p>
                    </div>

                    <button
                        onClick={() => navigate("/owner/add-property")}
                        className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#ffb77d] px-6 py-3 text-sm font-medium text-[#302017] shadow-[0_0_25px_rgba(255,183,125,0.18)] transition hover:bg-[#ffc493]"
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
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search properties by name, region, or ref code..."
                                className="w-full bg-transparent text-sm text-[#dce7e2] outline-none placeholder:text-[#82938c]"
                            />
                        </div>

                        {/* Sort + View */}
                        <div className="flex gap-2">
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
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

                            {/* View buttons */}
                            <div className="flex items-center rounded-full bg-[#07110e] p-1">
                                <button
                                    onClick={() => setView("grid")}
                                    aria-label="Grid view"
                                    className={`rounded-full p-2 transition ${view === "grid"
                                        ? "bg-[#1b2925] text-[#ffb77d]"
                                        : "text-[#a9b9b3]"
                                        }`}
                                >
                                    <GridIcon />
                                </button>

                                <button
                                    onClick={() => setView("list")}
                                    aria-label="List view"
                                    className={`rounded-full p-2 transition ${view === "list"
                                        ? "bg-[#1b2925] text-[#ffb77d]"
                                        : "text-[#a9b9b3]"
                                        }`}
                                >
                                    <ListIcon />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Status filters */}
                    <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
                        {filters.map((filter) => (
                            <button
                                key={filter.value}
                                onClick={() =>
                                    setActiveFilter(filter.value)
                                }
                                className={`shrink-0 rounded-full px-4 py-2 text-[10px] font-semibold uppercase tracking-wide transition ${activeFilter === filter.value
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

                {/* Properties */}
                {filteredProperties.length > 0 ? (
                    view === "grid" ? (
                        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                            {filteredProperties.map((property) => (
                                <PropertyCard
                                    key={property.id}
                                    property={property}
                                />
                            ))}
                        </section>
                    ) : (
                        <section className="flex flex-col gap-4">
                            {filteredProperties.map((property) => (
                                <PropertyListItem
                                    key={property.id}
                                    property={property}
                                />
                            ))}
                        </section>
                    )
                ) : (
                    <div className="flex min-h-64 flex-col items-center justify-center rounded-3xl border border-[#283b34] bg-[#101d19] px-6 text-center">
                        <SearchIcon />

                        <h2 className="mt-4 text-lg font-medium">
                            No properties found
                        </h2>

                        <p className="mt-2 text-sm text-[#a9b9b3]">
                            Try adjusting your search or selected filter.
                        </p>

                        <button
                            onClick={() => {
                                setSearch("");
                                setActiveFilter("all");
                            }}
                            className="mt-4 rounded-full bg-[#192923] px-4 py-2 text-xs text-[#ffb77d] hover:bg-[#22372e]"
                        >
                            Clear filters
                        </button>
                    </div>
                )}

                {/* Standards banner */}
                <SanctuaryStandards />
            </div>
        </div>
    );
}
