export const buildPropertyUpdateFormData = (data) => {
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

    if (data.latitude !== "" && data.latitude !== null) {
        formData.append("latitude", data.latitude);
    }

    if (data.longitude !== "" && data.longitude !== null) {
        formData.append("longitude", data.longitude);
    }

    // Amenities
    formData.append(
        "amenities",
        JSON.stringify(data.amenities ?? [])
    );

    // Spatial specifications
    formData.append("max_guests", data.max_guests);
    formData.append("bedrooms", data.bedrooms);
    formData.append("beds", data.beds);
    formData.append("bathrooms", data.bathrooms);

    // Features and house rules
    formData.append(
        "features",
        JSON.stringify(data.features ?? {})
    );

    formData.append(
        "house_rules",
        JSON.stringify(data.house_rules ?? {})
    );

    // Nightly rate
    formData.append(
        "price_per_night_paise",
        data.price_per_night_paise
    );

    // New photos
    (data.new_images ?? []).forEach((image) => {
        formData.append("new_images", image);
    });

    // Photos to remove
    (data.remove_photo_ids ?? []).forEach((photoId) => {
        formData.append("remove_photo_ids", photoId);
    });

    // Cover photo selection
    if (data.cover_photo_id) {
        formData.append("cover_photo_id", data.cover_photo_id);
    }

    if (
        data.cover_photo_index !== null &&
        data.cover_photo_index !== undefined
    ) {
        formData.append(
            "cover_photo_index",
            data.cover_photo_index
        );
    }

    return formData;
};