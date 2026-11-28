import { useEffect, useState } from "react";

export default function PhotoCard({
    image,
    index,
    isCover,
    onSetCover,
    onRemove,
}) {
    const [preview, setPreview] = useState("");

    useEffect(() => {
        const url = URL.createObjectURL(image);
        setPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [image]);

    return (
        <div className="overflow-hidden rounded-2xl border border-[#283b34] bg-[#101d19]">
            <div className="relative">
                {preview && (
                    <img
                        src={preview}
                        alt={image.name}
                        className="h-40 w-full object-cover"
                    />
                )}

                {isCover && (
                    <span className="absolute left-2 top-2 rounded-full bg-[#f38c3c] px-3 py-1 text-[10px] font-semibold text-[#321d10]">
                        COVER
                    </span>
                )}
            </div>

            <div className="flex items-center justify-between gap-2 p-3">
                <button
                    type="button"
                    onClick={onSetCover}
                    className="truncate text-xs text-[#b7c7c0]"
                >
                    {isCover ? "Cover photo" : "Set as cover"}
                </button>

                <button
                    type="button"
                    onClick={onRemove}
                    className="text-xs text-red-300"
                >
                    Remove
                </button>
            </div>
        </div>
    );
}