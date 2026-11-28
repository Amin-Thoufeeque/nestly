
export default function PropertyStatusBadge({ property }) {
    const styles = {
        active: "bg-[#10251f] text-[#b4d4c8]",
        pending: "bg-[#30271a] text-[#ffb77d]",
        archived: "bg-[#202b27] text-[#a7b7b1]",
        revision: "bg-[#33221a] text-[#ffb77d]",
    };

    const dotStyles = {
        active: "bg-[#8ec8b4]",
        pending: "bg-[#ff9c51]",
        archived: "bg-[#85938d]",
        revision: "bg-[#ff9c51]",
    };

    return (
        <div
            className={`flex items-center gap-2 rounded-full px-3 py-1 text-[9px] font-semibold uppercase tracking-wide ${styles[property.status] || styles.archived
                }`}
        >
            <span
                className={`h-1.5 w-1.5 rounded-full ${dotStyles[property.status] || dotStyles.archived
                    }`}
            />

            {property.statusLabel || "Unknown"}
        </div>
    );
}
