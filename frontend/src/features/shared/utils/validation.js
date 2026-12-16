const NAME_REGEX = /^[A-Za-z\s]+$/;

/**
 * Validate a person's name: required, letters and spaces only (no numbers or symbols).
 */
export function validateName(name) {
    const cleaned = (name || "").trim();

    if (!cleaned) {
        return "Name cannot be empty.";
    }

    if (!NAME_REGEX.test(cleaned)) {
        return "Name must contain only letters and spaces (no numbers or symbols).";
    }

    return "";
}

/**
 * Validate a strong password:
 * - At least 8 characters
 * - At least one uppercase letter, lowercase letter, number, and special character
 */
export function validateStrongPassword(password) {
    const value = password || "";

    if (value.length < 8) {
        return "Password must be at least 8 characters long.";
    }

    if (!/[A-Z]/.test(value)) {
        return "Password must contain at least one uppercase letter.";
    }

    if (!/[a-z]/.test(value)) {
        return "Password must contain at least one lowercase letter.";
    }

    if (!/\d/.test(value)) {
        return "Password must contain at least one number.";
    }

    if (!/[^A-Za-z0-9\s]/.test(value)) {
        return "Password must contain at least one special character.";
    }

    return "";
}
