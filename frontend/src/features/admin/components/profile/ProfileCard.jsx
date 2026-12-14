export default function ProfileCard({ children, className = "" }) {
    return (
        <section
            className={`rounded-2xl border border-white/5 bg-nestly-surface p-6 md:p-8 ${className}`}
        >
            {children}
        </section>
    );
}