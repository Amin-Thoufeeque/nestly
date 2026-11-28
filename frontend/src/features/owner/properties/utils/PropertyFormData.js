
export function buildPropertyFormData(data) {
    const formData = new FormData();

    // Basic information
    formData.append("title", data.title);
    formData.append("description", data.description);

    // Location
    formData.append("state", data.state);
    formData.append("district", data.district);
    formData.append("city", data.city);
    formData.append("locality", data.locality);
    formData.append("full_address", data.full_address);
    formData.append("pin_code", data.pin_code);

    if (data.latitude !== "") {
        formData.append("latitude", data.latitude);
    }

    if (data.longitude !== "") {
        formData.append("longitude", data.longitude);
    }

    // Pricing
    formData.append(
        "price_per_night_paise",
        data.price_per_night_paise
    );

    // Spatial specifications
    formData.append("max_guests", data.max_guests);
    formData.append("bedrooms", data.bedrooms);
    formData.append("beds", data.beds);
    formData.append("bathrooms", data.bathrooms);

    // JSON fields
    formData.append("features", JSON.stringify(data.features));
    formData.append(
        "house_rules",
        JSON.stringify(data.house_rules)
    );

    // Amenities (strings/names)
    (data.amenities || []).forEach((name) => {
        formData.append("amenities", name);
    });

    // Images
    (data.images || []).forEach((image) => {
        const file = image.file ?? image;

        if (!(file instanceof File)) {
            throw new Error("Invalid property image.");
        }

        formData.append("images", file);
    });

    // Cover image index
    formData.append(
        "cover_photo_index",
        data.cover_photo_index
    );

    return formData;
}
