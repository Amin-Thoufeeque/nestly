export function validatePropertyStep(step, data) {
    switch (step) {
        // =========================
        // BASIC INFO
        // =========================
        case 0:
            if (!data.title?.trim()) {
                return "Property title is required.";
            }

            if (!data.description?.trim()) {
                return "Property description is required.";
            }

            return "";

        // =========================
        // LOCATION
        // =========================
        case 1:
            if (!data.state) {
                return "Please select a state.";
            }

            if (!data.district?.trim()) {
                return "District is required.";
            }

            if (!data.city?.trim()) {
                return "City is required.";
            }

            if (!data.locality?.trim()) {
                return "Locality is required.";
            }

            if (!data.full_address?.trim()) {
                return "Full address is required.";
            }

            if (!/^\d{6}$/.test(data.pin_code?.trim())) {
                return "Please enter a valid 6-digit PIN code.";
            }

            if (
                data.latitude === "" ||
                data.longitude === "" ||
                data.latitude == null ||
                data.longitude == null
            ) {
                return "Latitude and longitude are required.";
            }

            if (
                Number(data.latitude) < -90 ||
                Number(data.latitude) > 90
            ) {
                return "Latitude must be between -90 and 90.";
            }

            if (
                Number(data.longitude) < -180 ||
                Number(data.longitude) > 180
            ) {
                return "Longitude must be between -180 and 180.";
            }

            return "";
        case 2:
            if (!data.amenities || data.amenities.length === 0) {
                return "Please select at least one amenity.";
            }
            break;
        // =========================
        // PHOTOS
        // =========================
        case 3:
            if (!data.images || data.images.length < 4) {
                return "You must upload at least 4 images.";
            }

            if (data.images.length > 10) {
                return "You can upload a maximum of 10 images.";
            }

            if (
                data.cover_photo_index < 0 ||
                data.cover_photo_index >= data.images.length
            ) {
                return "Please select a valid cover photo.";
            }

            return "";

        // =========================
        // SPATIAL SPECS
        // =========================
        case 4:
            if (
                !data.max_guests ||
                !data.bedrooms ||
                !data.beds ||
                !data.bathrooms
            ) {
                return "Please complete all spatial specifications.";
            }

            if (
                Number(data.max_guests) <= 0 ||
                Number(data.bedrooms) <= 0 ||
                Number(data.beds) <= 0 ||
                Number(data.bathrooms) <= 0
            ) {
                return "Spatial specifications must be greater than zero.";
            }

            return "";

        // =========================
        // NIGHTLY RATES
        // =========================
        case 6:
            if (!data.price_per_night_paise) {
                return "Nightly price is required.";
            }

            if (Number(data.price_per_night_paise) <= 0) {
                return "Nightly price must be greater than zero.";
            }

            return "";

        default:
            return "";
    }
}