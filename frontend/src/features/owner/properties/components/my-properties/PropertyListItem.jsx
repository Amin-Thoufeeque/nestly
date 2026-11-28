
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

export default function PropertyListItem({
    property,
    onEdit,
    onDetails,
}) {
    return (
        <article
            className="flex flex-col gap-4 overflow-hidden rounded-2xl border border-[#283b34] bg-[#11201b] p-4 transition-all duration-300 hover:border-[#536c60] sm:flex-row"
        >
            {/* Image */}
            {property.image ? (
                <img
                    src={property.image}
                    alt={property.name}
                    loading="lazy"
                    className="h-48 w-full rounded-xl object-cover transition-transform duration-300 sm:h-36 sm:w-48"
                />
            ) : (
                <div className="flex h-48 w-full items-center justify-center rounded-xl bg-[#1b2925] text-xs text-[#81938b] sm:h-36 sm:w-48">
                    No image
                </div>
            )}

            {/* Content */}
            <div className="flex flex-1 flex-col justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <PropertyStatusBadge property={property} />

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

                        <span>
                            {property.location || "Location unavailable"}
                        </span>
                    </p>
                </div>

                {/* Bottom section */}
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

                        <div>
                            <p className="text-[10px] uppercase text-[#a9b9b3]">
                                Rating
                            </p>

                            <p className="text-[#dce7e2]">
                                {property.rating
                                    ? `${property.rating} ★`
                                    : "No ratings"}
                            </p>
                        </div>
                    </div>

                    {/* Buttons */}
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={() => onEdit?.(property)}
                            className="rounded-full bg-[#192923] px-4 py-2 text-xs text-[#c6d3cd] transition hover:bg-[#22372e]"
                        >
                            Edit
                        </button>

                        <button
                            type="button"
                            onClick={() => onDetails?.(property)}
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
