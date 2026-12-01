import { useEffect, useRef, useState } from "react";
import PropertyStatusBadge from "./PropertyStatusBadge";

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

export default function PropertyCard({
    property,
    onEdit,
    onDetails,
    onReapply,
    reapplying = false,
}) {
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        if (!menuOpen) return;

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
    }, [menuOpen]);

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

                {/* Status */}
                <div className="absolute left-3 top-3 max-w-[75%]">
                    <PropertyStatusBadge property={property} />
                </div>

                {/* Property ID */}
                <div className="absolute right-3 top-3 rounded-full bg-[#07110e]/90 px-3 py-1 text-[9px] font-semibold tracking-wider text-[#bdccc5] backdrop-blur">
                    #{property.id}
                </div>

                {/* Location */}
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
                                        onEdit?.(property);
                                    }}
                                    className="w-full px-4 py-3 text-left text-sm text-[#cbd8d2] transition hover:bg-[#1a2924]"
                                >
                                    Edit property
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setMenuOpen(false);
                                        onDetails?.(property);
                                    }}
                                    className="w-full px-4 py-3 text-left text-sm text-[#cbd8d2] transition hover:bg-[#1a2924]"
                                >
                                    View details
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
                        onClick={() => onEdit?.(property)}
                        className="rounded-full bg-[#192923] px-3 py-2 text-xs text-[#c6d3cd] transition hover:bg-[#22372e]"
                    >
                        Edit Property
                    </button>

                    {/* Reapply - only for rejected properties */}
                    {property.approval_status === "REJECTED" && (
                        <button
                            type="button"
                            onClick={() => onReapply?.(property)}
                            disabled={reapplying}
                            className="rounded-full bg-[#ffb77d] px-3 py-2 text-xs font-medium text-[#302017] transition hover:bg-[#ffc493] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {reapplying
                                ? "Submitting..."
                                : "Reapply"}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => onDetails?.(property)}
                        className="ml-auto text-xs font-medium text-[#ffb77d] transition hover:text-[#ffc493]"
                    >
                        Details ↗
                    </button>
                </div>

                {/* Rejection reason */}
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

                {/* Block reason */}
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