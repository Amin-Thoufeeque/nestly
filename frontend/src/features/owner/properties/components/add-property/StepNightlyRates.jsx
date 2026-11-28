import FormField from "./shared/FormField";

export default function StepNightlyRates({ data, update }) {
    const priceInRupees =
        data.price_per_night_paise === ""
            ? ""
            : data.price_per_night_paise / 100;

    const handleChange = (value) => {
        update(
            "price_per_night_paise",
            value === ""
                ? ""
                : Math.round(Number(value) * 100)
        );
    };

    return (
        <div className="space-y-5">
            <FormField label="Nightly Rate (INR)" required>
                <input
                    type="number"
                    min="1"
                    value={priceInRupees}
                    onChange={(e) => handleChange(e.target.value)}
                    placeholder="Enter nightly price"
                    className={inputClass}
                />

                <p className="text-xs text-[#a9b9b3]">
                    Enter the price in Indian Rupees.
                </p>
            </FormField>

            <div className="rounded-2xl bg-[#101d19] p-5">
                <p className="text-xs text-[#a9b9b3]">
                    Nightly rate
                </p>

                <p className="mt-2 text-3xl font-semibold text-[#ffb77d]">
                    ₹
                    {priceInRupees
                        ? Number(priceInRupees).toLocaleString("en-IN")
                        : "0"}

                    <span className="text-sm font-normal text-[#a9b9b3]">
                        /night
                    </span>
                </p>
            </div>
        </div>
    );
}

const inputClass =
    "w-full rounded-xl bg-[#101d19] px-4 py-3 text-sm text-[#dce7e2] outline-none focus:ring-1 focus:ring-[#f38c3c]/50 placeholder:text-[#82938c]";