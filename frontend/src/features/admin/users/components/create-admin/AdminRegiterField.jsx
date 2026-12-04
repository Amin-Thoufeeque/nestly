import { useState } from "react";

const validators = {
    email: (value) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),

    phone: (value) =>
        /^[6-9]\d{9}$/.test(value),
};

const validationMessages = {
    email: "Please enter a valid email address.",
    phone: "Enter a valid 10-digit Indian mobile number.",
};

export default function AdminRegisterField({
    label,
    name,
    type = "text",
    placeholder,
    value,
    onChange,
    required = true,
    autoComplete,
}) {
    const [touched, setTouched] = useState(false);

    const isValidatedField = ["email", "phone"].includes(name);

    const isValid =
        !isValidatedField ||
        value === "" ||
        validators[name](value);

    const showError =
        touched &&
        (!isValid || (required && value.trim() === ""));

    const errorMessage =
        value.trim() === ""
            ? `${label} is required.`
            : validationMessages[name];

    const handleChange = (e) => {
        onChange(e);
    };

    return (
        <div>
            <label
                htmlFor={name}
                className="mb-2 block text-sm font-medium text-nestly-text"
            >
                {label}
            </label>

            <input
                id={name}
                name={name}
                type={type}
                value={value}
                onChange={handleChange}
                onBlur={() => setTouched(true)}
                placeholder={placeholder}
                required={required}
                autoComplete={autoComplete}
                maxLength={name === "phone" ? 10 : undefined}
                inputMode={
                    name === "phone"
                        ? "numeric"
                        : name === "email"
                            ? "email"
                            : undefined
                }
                className={`w-full rounded-xl border bg-nestly-bg px-4 py-3.5 text-sm text-nestly-text outline-none transition placeholder:text-white/25
                    ${showError
                        ? "border-red-500 focus:ring-2 focus:ring-red-500/15"
                        : "border-white/10 hover:border-white/20 focus:border-nestly-primary focus:ring-2 focus:ring-nestly-primary/15"
                    }`}
            />

            {showError && (
                <p className="mt-2 text-xs text-red-400">
                    {errorMessage}
                </p>
            )}
        </div>
    );
}