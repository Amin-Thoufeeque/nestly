import FormField from "./shared/FormField";

export default function StepSpatialSpecs({ data, update }) {
    const fields = [
        {
            label: "Maximum Guests",
            name: "max_guests",
        },
        {
            label: "Bedrooms",
            name: "bedrooms",
        },
        {
            label: "Beds",
            name: "beds",
        },
        {
            label: "Bathrooms",
            name: "bathrooms",
        },
    ];

    return (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {fields.map(({ label, name }) => (
                <FormField key={name} label={label} required>
                    <input
                        type="number"
                        min="1"
                        value={data[name]}
                        onChange={(e) =>
                            update(name, e.target.value)
                        }
                        placeholder={`Enter ${label.toLowerCase()}`}
                        className={inputClass}
                    />
                </FormField>
            ))}
        </div>
    );
}

const inputClass =
    "w-full rounded-xl bg-[#101d19] px-4 py-3 text-sm text-[#dce7e2] outline-none focus:ring-1 focus:ring-[#f38c3c]/50 placeholder:text-[#82938c]";