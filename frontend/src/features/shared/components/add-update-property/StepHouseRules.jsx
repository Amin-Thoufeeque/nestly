import KeyValueEditor from "./shared/KeyValueEditor";
import FormField from "./shared/FormField";

export default function StepHouseRules({ data, update }) {
    return (
        <FormField label="House Rules">
            <p className="mb-3 text-xs text-[#a9b9b3]">
                Add rules that guests must follow during their stay.
            </p>

            <KeyValueEditor
                data={data.house_rules}
                onChange={(value) => update("house_rules", value)}
                headingPlaceholder="Rule heading"
                descriptionPlaceholder="Rule description"
                buttonLabel="Add rule"
            />
        </FormField>
    );
}