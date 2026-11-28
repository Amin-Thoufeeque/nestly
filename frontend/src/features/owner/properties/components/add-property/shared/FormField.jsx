export default function FormField({ label, required = false, children }) {
    return (
        <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#b7c7c0]">
                {label}
                {required && (
                    <span className="ml-1 text-[#ffb77d]">*</span>
                )}
            </label>

            {children}
        </div>
    );
}