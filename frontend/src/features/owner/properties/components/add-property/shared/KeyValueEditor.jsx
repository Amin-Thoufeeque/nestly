import { useState } from "react";

export default function KeyValueEditor({
    data = {},
    onChange,
    headingPlaceholder = "Heading",
    descriptionPlaceholder = "Description",
    buttonLabel = "Add",
}) {
    const [heading, setHeading] = useState("");
    const [description, setDescription] = useState("");

    const addItem = () => {
        const key = heading.trim();
        const value = description.trim();

        if (!key || !value) return;

        if (Object.keys(data).some(
            (existing) => existing.toLowerCase() === key.toLowerCase()
        )) {
            return;
        }

        onChange({
            ...data,
            [key]: value,
        });

        setHeading("");
        setDescription("");
    };

    const removeItem = (key) => {
        const updated = { ...data };
        delete updated[key];

        onChange(updated);
    };

    return (
        <div className="space-y-4">
            <div className="space-y-3">
                <input
                    value={heading}
                    onChange={(e) => setHeading(e.target.value)}
                    placeholder={headingPlaceholder}
                    className={inputClass}
                />

                <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={descriptionPlaceholder}
                    rows={3}
                    className={inputClass}
                />

                <button
                    type="button"
                    onClick={addItem}
                    className={secondaryButton}
                >
                    + {buttonLabel}
                </button>
            </div>

            {Object.entries(data).map(([key, value]) => (
                <div
                    key={key}
                    className="flex items-start justify-between gap-3 rounded-xl bg-[#101d19] p-4"
                >
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-[#dce7e2]">
                            {key}
                        </p>

                        <p className="mt-1 break-words text-xs leading-5 text-[#a9b9b3]">
                            {value}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => removeItem(key)}
                        className="shrink-0 text-xs text-red-300"
                    >
                        Remove
                    </button>
                </div>
            ))}
        </div>
    );
}

const inputClass =
    "w-full rounded-xl bg-[#101d19] px-4 py-3 text-sm text-[#dce7e2] outline-none transition focus:ring-1 focus:ring-[#f38c3c]/50 placeholder:text-[#82938c]";

const secondaryButton =
    "rounded-full bg-[#1c2925] px-4 py-2 text-xs text-[#ffb77d] transition hover:bg-[#243832]";