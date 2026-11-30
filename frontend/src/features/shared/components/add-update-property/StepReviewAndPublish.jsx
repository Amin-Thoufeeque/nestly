
function ReviewSection({ title, onEdit, children }) {
    return (
        <div className="rounded-2xl bg-[#101d19] p-4">
            <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium text-[#ffb77d]">
                    {title}
                </h3>

                <button
                    type="button"
                    onClick={onEdit}
                    className="text-xs text-[#a9b9b3] hover:text-[#ffb77d]"
                >
                    Edit
                </button>
            </div>

            <div className="space-y-3">{children}</div>
        </div>
    );
}

function ReviewItem({ label, value }) {
    return (
        <div className="border-b border-white/5 pb-3 last:border-0 last:pb-0">
            <p className="text-[10px] uppercase tracking-wider text-[#82938c]">
                {label}
            </p>

            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[#dce7e2]">
                {value ?? "Not provided"}
            </p>
        </div>
    );
}

export default function StepReview({ data, onEdit }) {
    const price = Number(data.price_per_night_paise || 0) / 100;
    const amenities = data.amenities || [];
    const images = data.images || [];

    return (
        <div className="space-y-5">
            {/* Basic Information */}
            <ReviewSection
                title="Basic Information"
                onEdit={() => onEdit(0)}
            >
                <ReviewItem label="Title" value={data.title} />
                <ReviewItem label="Description" value={data.description} />

                <ReviewItem
                    label="Features"
                    value={
                        Object.keys(data.features || {}).length > 0
                            ? JSON.stringify(data.features, null, 2)
                            : "None"
                    }
                />
            </ReviewSection>

            {/* Location */}
            <ReviewSection title="Location" onEdit={() => onEdit(1)}>
                <ReviewItem label="State" value={data.state} />
                <ReviewItem label="District" value={data.district} />
                <ReviewItem label="City" value={data.city} />
                <ReviewItem label="Locality" value={data.locality} />
                <ReviewItem label="Address" value={data.full_address} />
                <ReviewItem label="PIN Code" value={data.pin_code} />

                <ReviewItem
                    label="Coordinates"
                    value={`${data.latitude || "N/A"}, ${data.longitude || "N/A"}`}
                />
            </ReviewSection>

            {/* Amenities */}
            <ReviewSection title="Amenities" onEdit={() => onEdit(2)}>
                <ReviewItem
                    label="Selected Amenities"
                    value={
                        amenities.length > 0
                            ? amenities.join(", ")
                            : "None"
                    }
                />
            </ReviewSection>

            {/* Photos */}
            <ReviewSection title="Photos" onEdit={() => onEdit(3)}>
                <ReviewItem
                    label="Image count"
                    value={images.length}
                />

                <ReviewItem
                    label="Cover image"
                    value={
                        images[data.cover_photo_index]?.name ||
                        "Not selected"
                    }
                />
            </ReviewSection>

            {/* Spatial Specifications */}
            <ReviewSection
                title="Spatial Specifications"
                onEdit={() => onEdit(4)}
            >
                <ReviewItem label="Guests" value={data.max_guests} />
                <ReviewItem label="Bedrooms" value={data.bedrooms} />
                <ReviewItem label="Beds" value={data.beds} />
                <ReviewItem label="Bathrooms" value={data.bathrooms} />
            </ReviewSection>

            {/* House Rules */}
            <ReviewSection title="House Rules" onEdit={() => onEdit(5)}>
                <ReviewItem
                    label="Rules"
                    value={
                        Object.keys(data.house_rules || {}).length > 0
                            ? JSON.stringify(data.house_rules, null, 2)
                            : "None"
                    }
                />
            </ReviewSection>

            {/* Nightly Rate */}
            <ReviewSection title="Nightly Rate" onEdit={() => onEdit(6)}>
                <ReviewItem
                    label="Price"
                    value={`₹${price.toLocaleString("en-IN")} / night`}
                />
            </ReviewSection>

            {/* Submission Notice */}
            <div className="rounded-2xl border border-[#f38c3c]/30 bg-[#f38c3c]/10 p-4">
                <p className="text-sm font-medium text-[#ffb77d]">
                    Ready for submission
                </p>

                <p className="mt-2 text-xs leading-5 text-[#b7c7c0]">
                    Your property will be submitted to Nestly administrators
                    for approval. It will not be publicly listed until
                    approved.
                </p>
            </div>
        </div>
    );
}
