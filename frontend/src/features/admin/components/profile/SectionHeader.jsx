export default function SectionHeader({ icon: Icon, title, description }) {
    return (
        <div className="mb-6 flex items-start gap-3">
            <div className="rounded-xl bg-nestly-primary/10 p-2.5 text-nestly-amber">
                <Icon size={19} />
            </div>

            <div>
                <h2 className="font-grotesk text-lg font-semibold text-nestly-text">
                    {title}
                </h2>

                <p className="mt-1 text-sm text-nestly-muted">
                    {description}
                </p>
            </div>
        </div>
    );
}