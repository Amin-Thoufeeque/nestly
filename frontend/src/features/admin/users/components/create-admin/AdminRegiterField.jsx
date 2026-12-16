import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { validateName, validateStrongPassword } from "../../../../shared/utils/validation";

const validators = {
    name: (value) => validateName(value),

    email: (value) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
            ? ""
            : "Please enter a valid email address.",

    phone: (value) =>
        /^[6-9]\d{9}$/.test(value)
            ? ""
            : "Enter a valid 10-digit Indian mobile number.",

    password: (value) => validateStrongPassword(value),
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
    const [showPassword, setShowPassword] = useState(false);

    const isPassword = type === "password";
    const inputType =
        isPassword && showPassword ? "text" : type;

    const isValidatedField = ["name", "email", "phone", "password"].includes(name);

    const validationError =
        isValidatedField && value !== ""
            ? validators[name](value)
            : "";

    const showError =
        touched &&
        (Boolean(validationError) || (required && value.trim() === ""));

    const errorMessage =
        value.trim() === ""
            ? `${label} is required.`
            : validationError;

    return (
        <div>
            <label
                htmlFor={name}
                className="mb-2 block text-sm font-medium text-nestly-text"
            >
                {label}
            </label>

            <div className="relative">
                <input
                    id={name}
                    name={name}
                    type={inputType}
                    value={value}
                    onChange={onChange}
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
                    className={`w-full rounded-xl border bg-nestly-bg px-4 py-3.5 text-sm text-nestly-text outline-none transition placeholder:text-white/25 ${isPassword ? "pr-12" : ""
                        } ${showError
                            ? "border-red-500 focus:ring-2 focus:ring-red-500/15"
                            : "border-white/10 hover:border-white/20 focus:border-nestly-primary focus:ring-2 focus:ring-nestly-primary/15"
                        }`}
                />

                {isPassword && (
                    <button
                        type="button"
                        onClick={() =>
                            setShowPassword((prev) => !prev)
                        }
                        aria-label={
                            showPassword
                                ? "Hide password"
                                : "Show password"
                        }
                        className="absolute inset-y-0 right-3 flex items-center text-nestly-muted transition hover:text-nestly-primary"
                    >
                        {showPassword ? (
                            <EyeOff size={18} />
                        ) : (
                            <Eye size={18} />
                        )}
                    </button>
                )}
            </div>

            {showError && (
                <p className="mt-2 text-xs text-red-400">
                    {errorMessage}
                </p>
            )}
        </div>
    );
}