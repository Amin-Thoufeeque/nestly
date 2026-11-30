import FormField from "./shared/FormField";
import KeyValueEditor from "./shared/KeyValueEditor";

export default function StepBasicInfo({ data, update }) {
    return (
        <div className="space-y-6">
            <FormField label="Property Title" required>
                <input
                    value={data.title}
                    onChange={(e) => update("title", e.target.value)}
                    maxLength={150}
                    placeholder="Enter property name"
                    className={inputClass}
                />
            </FormField>

            <FormField label="Property Description" required>
                <textarea
                    value={data.description}
                    onChange={(e) =>
                        update("description", e.target.value)
                    }
                    maxLength={1200}
                    rows={6}
                    placeholder="Describe your property..."
                    className={inputClass}
                />

                <p className="text-right text-xs text-[#ffb77d]">
                    {data.description.length} / 1200
                </p>
            </FormField>

            <FormField label="Property Features">
                <p className="mb-3 text-xs text-[#a9b9b3]">
                    Add features such as mountain views, private pool,
                    workspace, garden, etc.
                </p>

                <KeyValueEditor
                    data={data.features}
                    onChange={(value) => update("features", value)}
                    headingPlaceholder="Feature heading"
                    descriptionPlaceholder="Feature description"
                    buttonLabel="Add feature"
                />
            </FormField>
        </div>
    );
}

const inputClass =
    "w-full rounded-xl bg-[#101d19] px-4 py-3 text-sm text-[#dce7e2] outline-none focus:ring-1 focus:ring-[#f38c3c]/50 placeholder:text-[#82938c]";