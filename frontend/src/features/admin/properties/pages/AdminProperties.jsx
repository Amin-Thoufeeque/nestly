
import { useState, useEffect, useCallback } from "react";
import {
    Search,
    MapPin,
    ChevronLeft,
    ChevronRight,
    ArrowUpRight,
    SlidersHorizontal,
    MoreVertical,
    Eye,
    ShieldAlert,
    RefreshCw,
    Building2,
    Clock,
    CheckCircle2,
    XCircle,
    House,
} from "lucide-react";

import { getAdminPropertiesApi } from "../api/PropertyApi";
import { useNavigate } from "react-router-dom";

// ============================================================
// HELPERS
// ============================================================

const formatPrice = (price) => {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
    }).format(price / 100);
};

const formatDate = (date) => {
    if (!date) return "—";

    return new Date(date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
};

const getPropertyStatus = (property) => {
    if (property.is_blocked) {
        return "Blocked";
    }

    if (property.approval_status === "PENDING") {
        return "Pending";
    }

    if (property.approval_status === "REJECTED") {
        return "Rejected";
    }

    if (property.operational_status === "INACTIVE") {
        return "Inactive";
    }

    return "Active";
};

// ============================================================
// STATUS BADGE
// ============================================================

function StatusBadge({ status }) {
    const styles = {
        Active: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
        Pending: "bg-amber-500/10 text-amber-300 border-amber-500/20",
        Inactive: "bg-slate-500/10 text-slate-300 border-slate-500/20",
        Blocked: "bg-red-500/10 text-red-300 border-red-500/20",
        Rejected: "bg-rose-500/10 text-rose-300 border-rose-500/20",
    };

    const dots = {
        Active: "bg-emerald-400",
        Pending: "bg-amber-400",
        Inactive: "bg-slate-400",
        Blocked: "bg-red-400",
        Rejected: "bg-rose-400",
    };

    return (
        <span
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${styles[status] || styles.Inactive
                }`}
        >
            <span
                className={`h-1.5 w-1.5 rounded-full ${dots[status] || dots.Inactive
                    }`}
            />
            {status}
        </span>
    );
}

// ============================================================
// STAT CARD
// ============================================================

function StatCard({ title, value, description, icon: Icon }) {
    return (
        <div className="rounded-xl border border-[#24332e] bg-[#111d19] p-5">
            <div className="flex items-start justify-between">
                <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-[#8fa49b]">
                        {title}
                    </p>

                    <h3 className="mt-3 text-2xl font-semibold text-[#dce8e2]">
                        {value}
                    </h3>

                    {description && (
                        <p className="mt-1 text-xs text-[#849991]">
                            {description}
                        </p>
                    )}
                </div>

                <div className="rounded-lg bg-[#1b2b25] p-3 text-[#ffa66e]">
                    <Icon size={20} />
                </div>
            </div>
        </div>
    );
}

// ============================================================
// PROPERTY CARD / TABLE ROW
// ============================================================

function PropertyRow({ property, onView }) {
    const [menuOpen, setMenuOpen] = useState(false);

    const status = getPropertyStatus(property);

    const coverPhoto =
        property.photos?.find((photo) => photo.is_cover)?.url ||
        property.photos?.[0]?.url;

    return (
        <tr className="border-b border-[#1d2a25] transition hover:bg-[#14211c]">
            {/* PROPERTY */}

            <td className="px-5 py-5">
                <div className="flex min-w-[260px] items-center gap-4">
                    <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg border border-[#25352e] bg-[#17241f]">
                        {coverPhoto ? (
                            <img
                                src={coverPhoto}
                                alt={property.title}
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#70867c]">
                                <House size={24} />
                            </div>
                        )}
                    </div>

                    <div className="min-w-0">
                        <p className="font-medium text-[#dce8e2]">
                            {property.title}
                        </p>

                        <p className="mt-1 text-xs text-[#849991]">
                            ID #{property.id}
                        </p>

                        <p className="mt-1 text-xs text-[#a9b9b1]">
                            {property.max_guests
                                ? `${property.max_guests} guests`
                                : ""}
                            {property.bedrooms
                                ? ` · ${property.bedrooms} bedrooms`
                                : ""}
                        </p>
                    </div>
                </div>
            </td>

            {/* OWNER */}

            <td className="px-5 py-5">
                <div className="min-w-[180px]">
                    <p className="font-medium text-[#dce8e2]">
                        {property.owner?.name || "Unknown owner"}
                    </p>

                    <p className="mt-1 text-xs text-[#849991]">
                        {property.owner?.email || "—"}
                    </p>
                </div>
            </td>

            {/* LOCATION */}

            <td className="px-5 py-5">
                <div className="flex min-w-[140px] items-start gap-2 text-sm text-[#b6c6be]">
                    <MapPin
                        size={15}
                        className="mt-0.5 shrink-0 text-[#9fc5b9]"
                    />

                    <div>
                        <p>{property.locality || property.city_name || "—"}</p>

                        <p className="mt-1 text-xs text-[#849991]">
                            {property.city_name || ""}
                        </p>
                    </div>
                </div>
            </td>

            {/* PRICE */}

            <td className="px-5 py-5">
                <div className="whitespace-nowrap">
                    <span className="font-semibold text-[#dce8e2]">
                        {formatPrice(property.price_per_night_paise)}
                    </span>

                    <span className="ml-1 text-xs text-[#849991]">
                        / night
                    </span>
                </div>
            </td>

            {/* STATUS */}

            <td className="px-5 py-5">
                <StatusBadge status={status} />
            </td>

            {/* DATE */}

            <td className="px-5 py-5">
                <span className="whitespace-nowrap text-sm text-[#b6c6be]">
                    {formatDate(property.created_at)}
                </span>
            </td>

            {/* ACTION */}

            <td className="px-5 py-5">
                <div className="relative flex items-center gap-2">
                    <button
                        onClick={() => onView(property)}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#2a3b34] px-3 py-2 text-sm text-[#c5d3cc] transition hover:border-[#ffa66e]/50 hover:text-[#ffa66e]"
                    >
                        <Eye size={15} />
                        View
                    </button>

                    <button
                        onClick={() => setMenuOpen((prev) => !prev)}
                        className="rounded-lg p-2 text-[#9aafa5] transition hover:bg-[#21312a] hover:text-white"
                    >
                        <MoreVertical size={18} />
                    </button>

                    {menuOpen && (
                        <div className="absolute right-0 top-12 z-20 w-44 rounded-xl border border-[#2a3b34] bg-[#14211c] p-1 shadow-xl">
                            <button
                                onClick={() => {
                                    setMenuOpen(false);
                                    onView(property);
                                }}
                                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-[#c5d3cc] hover:bg-[#24352e]"
                            >
                                <Eye size={15} />
                                View details
                            </button>

                            {property.is_blocked && (
                                <div className="flex items-center gap-3 px-3 py-2 text-sm text-red-300">
                                    <ShieldAlert size={15} />
                                    Blocked
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </td>
        </tr>
    );
}

// ============================================================
// TABLE HEADER
// ============================================================

function PropertyTableHeader() {
    return (
        <thead>
            <tr className="border-b border-[#263630] bg-[#0d1814] text-left">
                {[
                    "PROPERTY",
                    "OWNER",
                    "LOCATION",
                    "PRICE",
                    "STATUS",
                    "LISTED ON",
                    "ACTIONS",
                ].map((heading) => (
                    <th
                        key={heading}
                        className="whitespace-nowrap px-5 py-4 text-xs font-medium tracking-wider text-[#9aafa5]"
                    >
                        {heading}
                    </th>
                ))}
            </tr>
        </thead>
    );
}

// ============================================================
// PAGINATION
// ============================================================

function Pagination({
    page,
    totalPages,
    totalCount,
    pageSize,
    onPageChange,
}) {
    const start = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
    const end = Math.min(page * pageSize, totalCount);

    return (
        <div className="flex flex-col gap-4 border-t border-[#24332e] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-[#91a59b]">
                Showing{" "}
                <span className="font-medium text-[#dce8e2]">
                    {start}–{end}
                </span>{" "}
                of{" "}
                <span className="font-medium text-[#dce8e2]">
                    {totalCount}
                </span>{" "}
                properties
            </p>

            <div className="flex items-center gap-2">
                <button
                    disabled={page <= 1}
                    onClick={() => onPageChange(page - 1)}
                    className="rounded-lg border border-[#263630] p-2 text-[#b6c6be] transition hover:bg-[#1c2a24] disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <ChevronLeft size={17} />
                </button>

                <span className="rounded-lg bg-[#ffa66e] px-4 py-2 text-sm font-medium text-[#17211c]">
                    {page}
                </span>

                <span className="px-2 text-sm text-[#849991]">
                    of {totalPages || 1}
                </span>

                <button
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    className="rounded-lg border border-[#263630] p-2 text-[#b6c6be] transition hover:bg-[#1c2a24] disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <ChevronRight size={17} />
                </button>
            </div>
        </div>
    );
}

// ============================================================
// LOADING STATE
// ============================================================

function LoadingRows() {
    return (
        <div className="space-y-4 p-5">
            {[1, 2, 3, 4, 5].map((item) => (
                <div
                    key={item}
                    className="flex animate-pulse items-center gap-4"
                >
                    <div className="h-16 w-20 rounded-lg bg-[#1d2a25]" />

                    <div className="flex-1 space-y-2">
                        <div className="h-4 w-40 rounded bg-[#1d2a25]" />
                        <div className="h-3 w-28 rounded bg-[#1d2a25]" />
                    </div>

                    <div className="hidden h-4 w-24 rounded bg-[#1d2a25] md:block" />
                    <div className="hidden h-4 w-20 rounded bg-[#1d2a25] lg:block" />
                </div>
            ))}
        </div>
    );
}

// ============================================================
// MAIN PAGE
// ============================================================

export default function AdminPropertiesPage() {
    const navigate = useNavigate();

    const [properties, setProperties] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [page, setPage] = useState(1);
    const [pageSize] = useState(10);

    const [totalCount, setTotalCount] = useState(0);

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");

    // --------------------------------------------------------
    // FETCH PROPERTIES
    // --------------------------------------------------------

    const fetchProperties = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const response = await getAdminPropertiesApi(page, pageSize);

            const data = response.data;

            setProperties(data.results || []);
            setTotalCount(data.count || 0);
        } catch (err) {
            setError(
                err.response?.data?.error?.message ||
                err.response?.data?.detail ||
                "Failed to load properties."
            );
        } finally {
            setLoading(false);
        }
    }, [page, pageSize]);

    useEffect(() => {
        fetchProperties();
    }, [fetchProperties]);

    // --------------------------------------------------------
    // FILTER CURRENT PAGE
    // --------------------------------------------------------

    const filteredProperties = properties.filter((property) => {
        const searchTerm = search.toLowerCase();

        const matchesSearch =
            property.title?.toLowerCase().includes(searchTerm) ||
            property.owner?.name?.toLowerCase().includes(searchTerm) ||
            property.owner?.email?.toLowerCase().includes(searchTerm) ||
            property.city_name?.toLowerCase().includes(searchTerm) ||
            property.locality?.toLowerCase().includes(searchTerm) ||
            String(property.id).includes(searchTerm);

        const status = getPropertyStatus(property);

        const matchesStatus =
            statusFilter === "ALL" || status === statusFilter;

        return matchesSearch && matchesStatus;
    });

    // --------------------------------------------------------
    // PAGINATION
    // --------------------------------------------------------

    const totalPages = Math.ceil(totalCount / pageSize);

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= totalPages) {
            setPage(newPage);
        }
    };

    // --------------------------------------------------------
    // VIEW PROPERTY
    // --------------------------------------------------------

    const handleViewProperty = (property) => {
        navigate(`/admin/properties/${property.id}`);
    };

    // --------------------------------------------------------
    // STATS
    // --------------------------------------------------------

    const activeCount = properties.filter(
        (property) => getPropertyStatus(property) === "Active"
    ).length;

    const blockedCount = properties.filter(
        (property) => getPropertyStatus(property) === "Blocked"
    ).length;

    const pendingCount = properties.filter(
        (property) => getPropertyStatus(property) === "Pending"
    ).length;

    // --------------------------------------------------------
    // RENDER
    // --------------------------------------------------------

    return (
        <div className="min-h-screen bg-[#091512] text-[#dce8e2]">

            {/* =================================================
                PAGE HEADER
            ================================================= */}

            <div className="px-5 py-8 sm:px-8 lg:px-10">

                {/* Breadcrumb */}

                <div className="mb-5 flex items-center gap-3 text-xs font-medium uppercase tracking-wider">
                    <span className="rounded-full bg-[#24352e] px-3 py-1.5 text-[#ffa66e]">
                        Inventory Operations
                    </span>

                    <span className="text-[#52675d]">/</span>

                    <span className="text-[#a9b9b1]">
                        Property Management
                    </span>
                </div>

                {/* Header */}

                <div className="flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">

                    <div>
                        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                            Property Management
                        </h1>

                        <p className="mt-3 max-w-xl text-sm leading-6 text-[#a9b9b1] sm:text-base">
                            Manage property listings, monitor their status and
                            review property information across Nestly.
                        </p>
                    </div>

                    {/* Requests button */}

                    <button
                        onClick={() =>
                            navigate("/admin/properties/requests")
                        }
                        className="inline-flex items-center justify-center gap-3 rounded-xl bg-[#ffa66e] px-5 py-3 font-medium text-[#17211c] transition hover:bg-[#ffb987]"
                    >
                        <Clock size={18} />

                        Property Requests

                        <ArrowUpRight size={17} />
                    </button>
                </div>

                {/* =================================================
                    STATS
                ================================================= */}

                <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

                    <StatCard
                        title="Total Properties"
                        value={totalCount.toLocaleString("en-IN")}
                        description="Registered listings"
                        icon={Building2}
                    />

                    <StatCard
                        title="Active"
                        value={activeCount}
                        description="Active on this page"
                        icon={CheckCircle2}
                    />

                    <StatCard
                        title="Pending"
                        value={pendingCount}
                        description="Pending on this page"
                        icon={Clock}
                    />

                    <StatCard
                        title="Blocked"
                        value={blockedCount}
                        description="Blocked on this page"
                        icon={ShieldAlert}
                    />
                </div>

                {/* =================================================
                    FILTERS
                ================================================= */}

                <div className="mt-8 flex flex-col gap-3 rounded-xl border border-[#24332e] bg-[#111d19] p-4 lg:flex-row">

                    {/* Search */}

                    <div className="relative flex-1">
                        <Search
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-[#849991]"
                        />

                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by property, owner, location or ID..."
                            className="w-full rounded-lg border border-[#25352e] bg-[#091512] py-3 pl-12 pr-4 text-sm text-[#dce8e2] outline-none transition placeholder:text-[#687d73] focus:border-[#ffa66e]/50"
                        />
                    </div>

                    {/* Status */}

                    <div className="relative min-w-[180px]">
                        <SlidersHorizontal
                            size={16}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-[#849991]"
                        />

                        <select
                            value={statusFilter}
                            onChange={(e) =>
                                setStatusFilter(e.target.value)
                            }
                            className="w-full appearance-none rounded-lg border border-[#25352e] bg-[#091512] py-3 pl-11 pr-4 text-sm text-[#c5d3cc] outline-none focus:border-[#ffa66e]/50"
                        >
                            <option value="ALL">All statuses</option>
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                            <option value="Blocked">Blocked</option>
                            <option value="Pending">Pending</option>
                            <option value="Rejected">Rejected</option>
                        </select>
                    </div>

                    {/* Refresh */}

                    <button
                        onClick={fetchProperties}
                        disabled={loading}
                        className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#25352e] bg-[#091512] px-4 py-3 text-sm text-[#c5d3cc] transition hover:bg-[#1c2a24] disabled:opacity-50"
                    >
                        <RefreshCw
                            size={16}
                            className={loading ? "animate-spin" : ""}
                        />

                        Refresh
                    </button>
                </div>

                {/* =================================================
                    TABLE
                ================================================= */}

                <div className="mt-6 overflow-hidden rounded-xl border border-[#24332e] bg-[#111d19]">

                    {/* Error */}

                    {error && (
                        <div className="flex items-center justify-between gap-4 border-b border-red-500/20 bg-red-500/5 px-5 py-4">
                            <p className="text-sm text-red-300">{error}</p>

                            <button
                                onClick={fetchProperties}
                                className="text-sm text-red-300 underline"
                            >
                                Retry
                            </button>
                        </div>
                    )}

                    {/* Table */}

                    <div className="overflow-x-auto">

                        {loading ? (
                            <LoadingRows />
                        ) : filteredProperties.length === 0 ? (
                            <div className="flex flex-col items-center justify-center px-6 py-20 text-center">

                                <div className="rounded-xl bg-[#1b2b25] p-4 text-[#849991]">
                                    <Building2 size={28} />
                                </div>

                                <h3 className="mt-4 font-medium text-[#dce8e2]">
                                    No properties found
                                </h3>

                                <p className="mt-2 text-sm text-[#849991]">
                                    Try changing your search or filters.
                                </p>
                            </div>
                        ) : (
                            <table className="w-full min-w-[1100px]">

                                <PropertyTableHeader />

                                <tbody>
                                    {filteredProperties.map((property) => (
                                        <PropertyRow
                                            key={property.id}
                                            property={property}
                                            onView={handleViewProperty}
                                        />
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Pagination */}

                    {!loading && (
                        <Pagination
                            page={page}
                            totalPages={totalPages}
                            totalCount={totalCount}
                            pageSize={pageSize}
                            onPageChange={handlePageChange}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}
