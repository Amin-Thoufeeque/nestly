import { useEffect, useMemo, useState } from "react";
import {
    Search,
    Eye,
    X,
    Check,
    Ban,
    MapPin,
    BedDouble,
    Bath,
    Users,
    ChevronLeft,
    ChevronRight,
    Loader2,
    AlertCircle,
} from "lucide-react";

import { getAdminApprovalDetailApi, getAdminApprovalsApi, reviewPropertyApprovalApi } from "../api/propertyApi";

const formatDate = (date) => {
    if (!date) return "—";

    return new Date(date).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const formatPrice = (price) => {
    if (price == null) return "—";

    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
    }).format(price / 100);
};

// =====================================================
// STATUS BADGE
// =====================================================

function ApprovalStatusBadge({ status }) {
    const styles = {
        PENDING: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        APPROVED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        REJECTED: "bg-rose-500/10 text-rose-400 border-rose-500/20",
    };

    const dots = {
        PENDING: "bg-amber-400",
        APPROVED: "bg-emerald-400",
        REJECTED: "bg-rose-400",
    };

    return (
        <span
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-medium ${styles[status] || styles.PENDING
                }`}
        >
            <span className={`w-1.5 h-1.5 rounded-full ${dots[status] || dots.PENDING}`} />
            {status}
        </span>
    );
}

// =====================================================
// HEADER
// =====================================================

function ApprovalHeader() {
    return (
        <div className="mb-8">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#b7a596] mb-4">
                <span>Sanctuary Central Command</span>
                <span>/</span>
                <span>Directory</span>
                <span>/</span>
                <span className="text-[#f4ad78]">Property Approvals</span>
            </div>

            <h1 className="text-3xl md:text-4xl font-semibold text-[#d9e5e1]">
                Property Approvals
            </h1>

            <p className="text-[#b7a596] mt-2 max-w-2xl leading-relaxed">
                Review submitted properties, verify listing information and
                manage property publication across Nestly.
            </p>
        </div>
    );
}

// =====================================================
// TOOLBAR
// =====================================================

function ApprovalToolbar({
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
}) {
    return (
        <div className="flex flex-col lg:flex-row gap-3 p-3 rounded-2xl bg-[#14201d] border border-white/5 mb-6">
            <div className="flex items-center flex-1 bg-[#0e1916] rounded-xl px-4 py-3">
                <Search size={18} className="text-[#b7a596] mr-3 shrink-0" />

                <input
                    type="text"
                    placeholder="Search by property, owner, city..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full bg-transparent outline-none text-sm text-[#d9e5e1] placeholder:text-[#77857f]"
                />
            </div>

            <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-[#0e1916] rounded-xl px-4 py-3 text-sm text-[#c7d3cf] outline-none border border-white/5"
            >
                <option value="ALL">All statuses</option>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
            </select>
        </div>
    );
}

// =====================================================
// APPROVAL ROW
// =====================================================

function ApprovalRow({ approval, onReview }) {
    const property = approval.property_details;

    const coverPhoto =
        property?.photos?.find((photo) => photo.is_cover) ||
        property?.photos?.[0];

    return (
        <tr className="border-t border-white/[0.04] hover:bg-white/[0.02] transition-colors">
            {/* PROPERTY */}
            <td className="px-5 py-4">
                <div className="flex items-center gap-3 min-w-[230px]">
                    <div className="w-14 h-12 rounded-xl overflow-hidden bg-[#24332e] shrink-0">
                        {coverPhoto?.url ? (
                            <img
                                src={coverPhoto.url}
                                alt={property.title}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center text-[#82938b] text-xs">
                                No image
                            </div>
                        )}
                    </div>

                    <div className="min-w-0">
                        <p className="text-sm font-medium text-[#d9e5e1] truncate max-w-[200px]">
                            {property?.title || "Untitled property"}
                        </p>

                        <p className="text-xs text-[#9aaba3] mt-1">
                            #APR-{approval.id}
                        </p>
                    </div>
                </div>
            </td>

            {/* OWNER */}
            <td className="px-5 py-4">
                <p className="text-sm text-[#d9e5e1]">
                    {property?.owner?.name || "Unknown owner"}
                </p>

                <p className="text-xs text-[#9aaba3] mt-1">
                    {property?.owner?.email || "—"}
                </p>
            </td>

            {/* LOCATION */}
            <td className="px-5 py-4">
                <p className="text-sm text-[#d9e5e1]">
                    {property?.city_name || "—"}
                </p>

                <p className="text-xs text-[#9aaba3] mt-1">
                    {property?.district_name || property?.state_name || ""}
                </p>
            </td>

            {/* SUBMITTED */}
            <td className="px-5 py-4 whitespace-nowrap">
                <p className="text-sm text-[#c5d0cc]">
                    {formatDate(approval.created_at)}
                </p>
            </td>

            {/* STATUS */}
            <td className="px-5 py-4">
                <ApprovalStatusBadge status={approval.status} />
            </td>

            {/* ACTION */}
            <td className="px-5 py-4 text-right">
                <button
                    onClick={() => onReview(approval)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1b2a25] hover:bg-[#263832] text-[#d9e5e1] text-sm transition-colors"
                >
                    <Eye size={15} />
                    Review
                </button>
            </td>
        </tr>
    );
}

// =====================================================
// EMPTY STATE
// =====================================================

function EmptyState({ message }) {
    return (
        <div className="py-16 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#172722] flex items-center justify-center mx-auto mb-4">
                <AlertCircle size={22} className="text-[#8a9b93]" />
            </div>

            <p className="text-[#d9e5e1] font-medium">{message}</p>

            <p className="text-sm text-[#8a9b93] mt-2">
                Try changing your filters.
            </p>
        </div>
    );
}

// =====================================================
// REJECT MODAL
// =====================================================

function RejectModal({
    onClose,
    onSubmit,
    loading,
}) {
    const [reason, setReason] = useState("");

    const handleSubmit = () => {
        if (!reason.trim()) return;

        onSubmit(reason);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-md bg-[#111e1a] border border-white/10 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-5">
                    <h2 className="text-lg font-semibold text-[#d9e5e1]">
                        Reject Property
                    </h2>

                    <button
                        onClick={onClose}
                        disabled={loading}
                        className="text-[#8a9b93] hover:text-white"
                    >
                        <X size={20} />
                    </button>
                </div>

                <p className="text-sm text-[#9aaba3] mb-4">
                    Provide a reason for rejecting this property. This reason
                    will be shared with the property owner.
                </p>

                <textarea
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Explain why this property is being rejected..."
                    rows={4}
                    className="w-full resize-none bg-[#0b1512] border border-white/10 rounded-xl p-4 text-sm text-[#d9e5e1] outline-none focus:border-[#f4ad78]/50"
                />

                <div className="flex justify-end gap-3 mt-5">
                    <button
                        onClick={onClose}
                        disabled={loading}
                        className="px-4 py-2 rounded-xl text-sm text-[#aab9b2] hover:bg-white/5"
                    >
                        Cancel
                    </button>

                    <button
                        onClick={handleSubmit}
                        disabled={!reason.trim() || loading}
                        className="px-4 py-2 rounded-xl text-sm bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 disabled:opacity-40"
                    >
                        {loading ? "Rejecting..." : "Reject property"}
                    </button>
                </div>
            </div>
        </div>
    );
}

// =====================================================
// REVIEW MODAL
// =====================================================

function ReviewModal({
    approval,
    onClose,
    onApprove,
    onReject,
    actionLoading,
}) {
    const property = approval?.property_details;

    const [showRejectModal, setShowRejectModal] = useState(false);

    if (!approval) return null;

    const coverPhoto =
        property?.photos?.find((photo) => photo.is_cover) ||
        property?.photos?.[0];

    const amenities = property?.amenities || [];

    return (
        <>
            <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="w-full max-w-5xl max-h-[90vh] overflow-y-auto bg-[#111e1a] border border-white/10 rounded-2xl">
                    {/* MODAL HEADER */}
                    <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-5 bg-[#111e1a] border-b border-white/5">
                        <div>
                            <p className="text-xs uppercase tracking-wider text-[#f4ad78] mb-2">
                                Property review
                            </p>

                            <h2 className="text-xl font-semibold text-[#d9e5e1]">
                                {property?.title}
                            </h2>
                        </div>

                        <button
                            onClick={onClose}
                            className="text-[#8a9b93] hover:text-white"
                        >
                            <X size={22} />
                        </button>
                    </div>

                    {/* CONTENT */}
                    <div className="p-6 space-y-8">
                        {/* PHOTOS */}
                        <section>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="h-64 rounded-2xl overflow-hidden bg-[#24332e]">
                                    {coverPhoto?.url ? (
                                        <img
                                            src={coverPhoto.url}
                                            alt={property?.title}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <div className="flex items-center justify-center h-full text-[#8a9b93]">
                                            No photos
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    {property?.photos
                                        ?.filter((photo) => photo.id !== coverPhoto?.id)
                                        .slice(0, 4)
                                        .map((photo) => (
                                            <div
                                                key={photo.id}
                                                className="h-[122px] rounded-xl overflow-hidden bg-[#24332e]"
                                            >
                                                <img
                                                    src={photo.url}
                                                    alt=""
                                                    className="w-full h-full object-cover"
                                                />
                                            </div>
                                        ))}
                                </div>
                            </div>
                        </section>

                        {/* PROPERTY DETAILS */}
                        <section>
                            <h3 className="text-lg font-semibold text-[#d9e5e1] mb-4">
                                Property information
                            </h3>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="bg-[#172722] rounded-xl p-4">
                                    <p className="text-xs text-[#8a9b93] mb-2">
                                        Description
                                    </p>

                                    <p className="text-sm text-[#c7d3cf] leading-relaxed whitespace-pre-wrap">
                                        {property?.description || "No description"}
                                    </p>
                                </div>

                                <div className="bg-[#172722] rounded-xl p-4">
                                    <p className="text-xs text-[#8a9b93] mb-2">
                                        Location
                                    </p>

                                    <div className="flex items-start gap-2 text-sm text-[#c7d3cf]">
                                        <MapPin size={16} className="text-[#f4ad78] mt-0.5 shrink-0" />

                                        <div>
                                            <p>{property?.locality || "—"}</p>
                                            <p>{property?.city_name}, {property?.district_name}</p>
                                            <p>{property?.state_name}</p>
                                            <p className="text-[#8a9b93] mt-1">
                                                {property?.full_address}
                                            </p>
                                            <p>{property?.pin_code}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
                                <DetailStat
                                    icon={<Users size={17} />}
                                    label="Guests"
                                    value={property?.max_guests}
                                />

                                <DetailStat
                                    icon={<BedDouble size={17} />}
                                    label="Bedrooms"
                                    value={property?.bedrooms}
                                />

                                <DetailStat
                                    icon={<BedDouble size={17} />}
                                    label="Beds"
                                    value={property?.beds}
                                />

                                <DetailStat
                                    icon={<Bath size={17} />}
                                    label="Bathrooms"
                                    value={property?.bathrooms}
                                />
                            </div>

                            <div className="mt-4 bg-[#172722] rounded-xl p-4">
                                <p className="text-xs text-[#8a9b93] mb-2">
                                    Nightly price
                                </p>

                                <p className="text-xl font-semibold text-[#f4ad78]">
                                    {formatPrice(property?.price_per_night_paise)}
                                </p>
                            </div>
                        </section>

                        {/* AMENITIES */}
                        <section>
                            <h3 className="text-lg font-semibold text-[#d9e5e1] mb-4">
                                Amenities
                            </h3>

                            {amenities.length ? (
                                <div className="flex flex-wrap gap-2">
                                    {amenities.map((amenity) => (
                                        <span
                                            key={amenity.id}
                                            className="px-3 py-2 bg-[#172722] border border-white/5 rounded-xl text-sm text-[#c7d3cf]"
                                        >
                                            {amenity.name}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <p className="text-sm text-[#8a9b93]">
                                    No amenities listed.
                                </p>
                            )}
                        </section>

                        {/* FEATURES */}
                        <section>
                            <h3 className="text-lg font-semibold text-[#d9e5e1] mb-4">
                                Features
                            </h3>

                            <pre className="bg-[#172722] rounded-xl p-4 text-sm text-[#c7d3cf] overflow-x-auto whitespace-pre-wrap">
                                {JSON.stringify(property?.features || {}, null, 2)}
                            </pre>
                        </section>

                        {/* HOUSE RULES */}
                        <section>
                            <h3 className="text-lg font-semibold text-[#d9e5e1] mb-4">
                                House rules
                            </h3>

                            <pre className="bg-[#172722] rounded-xl p-4 text-sm text-[#c7d3cf] overflow-x-auto whitespace-pre-wrap">
                                {JSON.stringify(property?.house_rules || {}, null, 2)}
                            </pre>
                        </section>

                        {/* OWNER */}
                        <section>
                            <h3 className="text-lg font-semibold text-[#d9e5e1] mb-4">
                                Owner information
                            </h3>

                            <div className="bg-[#172722] rounded-xl p-4 flex flex-wrap gap-6">
                                <div>
                                    <p className="text-xs text-[#8a9b93] mb-1">
                                        Name
                                    </p>

                                    <p className="text-sm text-[#d9e5e1]">
                                        {property?.owner?.name || "—"}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs text-[#8a9b93] mb-1">
                                        Email
                                    </p>

                                    <p className="text-sm text-[#d9e5e1]">
                                        {property?.owner?.email || "—"}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs text-[#8a9b93] mb-1">
                                        Phone
                                    </p>

                                    <p className="text-sm text-[#d9e5e1]">
                                        {property?.owner?.phone || "—"}
                                    </p>
                                </div>
                            </div>
                        </section>

                        {/* SUBMISSION INFO */}
                        <section>
                            <h3 className="text-lg font-semibold text-[#d9e5e1] mb-4">
                                Submission information
                            </h3>

                            <div className="bg-[#172722] rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <p className="text-xs text-[#8a9b93] mb-1">
                                        Submitted
                                    </p>

                                    <p className="text-sm text-[#d9e5e1]">
                                        {formatDate(approval.created_at)}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs text-[#8a9b93] mb-1">
                                        Approval ID
                                    </p>

                                    <p className="text-sm text-[#d9e5e1]">
                                        #{approval.id}
                                    </p>
                                </div>
                            </div>
                        </section>
                    </div>

                    {/* FOOTER ACTIONS */}
                    <div className="sticky bottom-0 bg-[#111e1a] border-t border-white/5 px-6 py-5 flex flex-col sm:flex-row justify-between gap-3">
                        <button
                            onClick={onClose}
                            className="px-4 py-2.5 rounded-xl text-sm text-[#aab9b2] hover:bg-white/5"
                        >
                            Close
                        </button>

                        {approval.status === "PENDING" && (
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setShowRejectModal(true)}
                                    disabled={actionLoading}
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-rose-500/20 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 text-sm disabled:opacity-40"
                                >
                                    <Ban size={16} />
                                    Reject
                                </button>

                                <button
                                    onClick={onApprove}
                                    disabled={actionLoading}
                                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 text-sm disabled:opacity-40"
                                >
                                    <Check size={16} />
                                    Approve
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* REJECTION MODAL */}
            {showRejectModal && (
                <RejectModal
                    loading={actionLoading}
                    onClose={() => setShowRejectModal(false)}
                    onSubmit={(reason) => {
                        onReject(reason);
                    }}
                />
            )}
        </>
    );
}

// =====================================================
// DETAIL STAT
// =====================================================

function DetailStat({ icon, label, value }) {
    return (
        <div className="bg-[#172722] rounded-xl p-4">
            <div className="flex items-center gap-2 text-[#8a9b93] mb-2">
                {icon}
                <span className="text-xs">{label}</span>
            </div>

            <p className="text-lg font-semibold text-[#d9e5e1]">
                {value ?? "—"}
            </p>
        </div>
    );
}

// =====================================================
// MAIN PAGE
// =====================================================

export default function PropertyApprovals() {
    const [approvals, setApprovals] = useState([]);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("PENDING");

    const [loading, setLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState(false);
    const [error, setError] = useState("");

    const [selectedApproval, setSelectedApproval] = useState(null);

    // -------------------------------------------------
    // FETCH APPROVALS
    // -------------------------------------------------

    const fetchApprovals = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await getAdminApprovalsApi(
                statusFilter === "ALL" ? null : statusFilter
            );

            setApprovals(response.data);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to load property approvals."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchApprovals();
    }, [statusFilter]);

    // -------------------------------------------------
    // SEARCH FILTER
    // -------------------------------------------------

    const filteredApprovals = useMemo(() => {
        const query = search.toLowerCase().trim();

        if (!query) return approvals;

        return approvals.filter((approval) => {
            const property = approval.property_details;

            return (
                property?.title?.toLowerCase().includes(query) ||
                property?.owner?.name?.toLowerCase().includes(query) ||
                property?.owner?.email?.toLowerCase().includes(query) ||
                property?.city_name?.toLowerCase().includes(query) ||
                property?.district_name?.toLowerCase().includes(query)
            );
        });
    }, [approvals, search]);

    // -------------------------------------------------
    // REVIEW DETAILS
    // -------------------------------------------------

    const handleReview = async (approval) => {
        try {
            setError("");

            // Fetch fresh detail instead of relying only on list data
            const response = await getAdminApprovalDetailApi(approval.id);

            setSelectedApproval(response.data);
        } catch (err) {
            // Fallback to the list item if detail fetch fails
            setSelectedApproval(approval);

            setError(
                err.response?.data?.message ||
                "Unable to load approval details."
            );
        }
    };

    // -------------------------------------------------
    // APPROVE
    // -------------------------------------------------

    const handleApprove = async () => {
        if (!selectedApproval) return;

        try {
            setActionLoading(true);
            setError("");

            const response = await reviewPropertyApprovalApi(
                selectedApproval.id,
                "APPROVED"
            );

            setSelectedApproval(response.data.approval || null);

            await fetchApprovals();

            setSelectedApproval(null);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to approve property."
            );
        } finally {
            setActionLoading(false);
        }
    };

    // -------------------------------------------------
    // REJECT
    // -------------------------------------------------

    const handleReject = async (reason) => {
        if (!selectedApproval) return;

        try {
            setActionLoading(true);
            setError("");

            await reviewPropertyApprovalApi(
                selectedApproval.id,
                "REJECTED",
                reason
            );

            await fetchApprovals();

            setSelectedApproval(null);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                "Unable to reject property."
            );
        } finally {
            setActionLoading(false);
        }
    };

    // -------------------------------------------------
    // RENDER
    // -------------------------------------------------

    return (
        <div className="min-h-screen bg-[#081310] text-[#d9e5e1]">
            <div className="max-w-[1500px] mx-auto px-5 md:px-10 py-10">
                <ApprovalHeader />

                {/* TOOLBAR */}
                <ApprovalToolbar
                    search={search}
                    setSearch={setSearch}
                    statusFilter={statusFilter}
                    setStatusFilter={setStatusFilter}
                />

                {/* ERROR */}
                {error && (
                    <div className="flex items-center gap-3 p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 mb-5">
                        <AlertCircle size={18} />
                        <p className="text-sm">{error}</p>

                        <button
                            onClick={() => setError("")}
                            className="ml-auto"
                        >
                            <X size={18} />
                        </button>
                    </div>
                )}

                {/* TABLE */}
                <div className="bg-[#0d1915] rounded-2xl border border-white/[0.04] overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[1000px]">
                            <thead>
                                <tr className="bg-[#0b1512] text-xs uppercase tracking-wider text-[#b7a596]">
                                    <th className="text-left px-5 py-5 font-medium">
                                        Property
                                    </th>

                                    <th className="text-left px-5 py-5 font-medium">
                                        Owner
                                    </th>

                                    <th className="text-left px-5 py-5 font-medium">
                                        Location
                                    </th>

                                    <th className="text-left px-5 py-5 font-medium">
                                        Submitted
                                    </th>

                                    <th className="text-left px-5 py-5 font-medium">
                                        Status
                                    </th>

                                    <th className="text-right px-5 py-5 font-medium">
                                        Actions
                                    </th>
                                </tr>
                            </thead>

                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={6}>
                                            <div className="py-20 flex flex-col items-center gap-3 text-[#8a9b93]">
                                                <Loader2
                                                    size={28}
                                                    className="animate-spin"
                                                />

                                                <p className="text-sm">
                                                    Loading property approvals...
                                                </p>
                                            </div>
                                        </td>
                                    </tr>
                                ) : filteredApprovals.length === 0 ? (
                                    <tr>
                                        <td colSpan={6}>
                                            <EmptyState
                                                message="No property approvals found"
                                            />
                                        </td>
                                    </tr>
                                ) : (
                                    filteredApprovals.map((approval) => (
                                        <ApprovalRow
                                            key={approval.id}
                                            approval={approval}
                                            onReview={handleReview}
                                        />
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>

                    {/* FOOTER */}
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-5 py-4 border-t border-white/[0.04]">
                        <p className="text-sm text-[#9aaba3]">
                            Showing{" "}
                            <span className="text-[#d9e5e1]">
                                {filteredApprovals.length}
                            </span>{" "}
                            approval records
                        </p>

                        <button
                            onClick={fetchApprovals}
                            className="px-4 py-2 rounded-xl bg-[#172722] hover:bg-[#263832] text-sm text-[#d9e5e1] transition-colors"
                        >
                            Refresh
                        </button>
                    </div>
                </div>
            </div>

            {/* REVIEW MODAL */}
            {selectedApproval && (
                <ReviewModal
                    approval={selectedApproval}
                    onClose={() => setSelectedApproval(null)}
                    onApprove={handleApprove}
                    onReject={handleReject}
                    actionLoading={actionLoading}
                />
            )}
        </div>
    );
}