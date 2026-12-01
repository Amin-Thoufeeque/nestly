import PhotoCard from "./shared/PhotoCard";

export default function StepPhotos({ data, update }) {
    const isUpdateMode =
        Array.isArray(data.existing_images) &&
        Array.isArray(data.new_images);

    // -------------------------
    // ADD MODE
    // -------------------------

    const addImages = (files) => {
        const selected = Array.from(files);

        update("images", [
            ...data.images,
            ...selected.slice(0, 10 - data.images.length),
        ]);
    };

    const removeImage = (index) => {
        const images = data.images.filter(
            (_, imageIndex) => imageIndex !== index
        );

        let coverIndex = data.cover_photo_index;

        if (index === coverIndex) {
            coverIndex = 0;
        } else if (index < coverIndex) {
            coverIndex -= 1;
        }

        update("images", images);
        update("cover_photo_index", coverIndex);
    };

    // -------------------------
    // UPDATE MODE
    // -------------------------

    const addNewImages = (files) => {
        const selected = Array.from(files);

        const existingCount =
            data.existing_images.length -
            data.remove_photo_ids.length;

        const totalCount =
            existingCount + data.new_images.length;

        const remainingSlots = 10 - totalCount;

        if (remainingSlots <= 0) return;

        update("new_images", [
            ...data.new_images,
            ...selected.slice(0, remainingSlots),
        ]);
    };

    const removeExistingImage = (photoId) => {
        const removed = data.remove_photo_ids ?? [];

        if (removed.includes(photoId)) return;

        update("remove_photo_ids", [
            ...removed,
            photoId,
        ]);

        // If the removed photo was selected as cover,
        // clear the selection.
        if (data.cover_photo_id === photoId) {
            update("cover_photo_id", "");
        }
    };

    const removeNewImage = (index) => {
        const images = data.new_images.filter(
            (_, imageIndex) => imageIndex !== index
        );

        let coverIndex = data.cover_photo_index;

        if (coverIndex === index) {
            coverIndex = null;
        } else if (
            coverIndex !== null &&
            coverIndex > index
        ) {
            coverIndex -= 1;
        }

        update("new_images", images);
        update("cover_photo_index", coverIndex);
    };

    const setExistingCover = (photoId) => {
        update("cover_photo_id", photoId);
        update("cover_photo_index", null);
    };

    const setNewCover = (index) => {
        update("cover_photo_index", index);
        update("cover_photo_id", "");
    };

    // -------------------------
    // UPDATE MODE UI
    // -------------------------

    if (isUpdateMode) {
        const removedIds = data.remove_photo_ids ?? [];

        const visibleExistingImages = data.existing_images.filter(
            (photo) => !removedIds.includes(photo.id)
        );

        const totalImages =
            visibleExistingImages.length +
            data.new_images.length;

        const remainingSlots = Math.max(0, 10 - totalImages);

        return (
            <div className="space-y-6">
                {/* Upload */}
                <div className="rounded-2xl border border-dashed border-[#536c60] bg-[#101d19] p-6 text-center">
                    <p className="text-sm text-[#dce7e2]">
                        Manage property images
                    </p>

                    <p className="mt-2 text-xs text-[#a9b9b3]">
                        Minimum 4 · Maximum 10 images
                    </p>

                    <label
                        className={`mt-5 inline-flex cursor-pointer rounded-full px-5 py-3 text-sm font-medium ${remainingSlots > 0
                                ? "bg-[#f38c3c] text-[#321d10] hover:bg-[#ffb77d]"
                                : "cursor-not-allowed bg-[#293731] text-[#87958e]"
                            }`}
                    >
                        Add Images

                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            hidden
                            disabled={remainingSlots <= 0}
                            onChange={(e) => {
                                addNewImages(e.target.files);
                                e.target.value = "";
                            }}
                        />
                    </label>
                </div>

                {/* Existing photos */}
                {visibleExistingImages.length > 0 && (
                    <div>
                        <h3 className="mb-3 text-sm font-medium text-[#dce7e2]">
                            Existing Photos
                        </h3>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {visibleExistingImages.map((photo) => (
                                <div
                                    key={photo.id}
                                    className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#101d19]"
                                >
                                    <img
                                        src={photo.image_url ?? photo.url}
                                        alt="Property"
                                        className="h-40 w-full object-cover"
                                    />

                                    {data.cover_photo_id === photo.id && (
                                        <span className="absolute left-2 top-2 rounded-full bg-[#f38c3c] px-3 py-1 text-xs font-semibold text-[#321d10]">
                                            Cover
                                        </span>
                                    )}

                                    {data.cover_photo_id !== photo.id && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setExistingCover(photo.id)
                                            }
                                            className="absolute left-2 top-2 rounded-full bg-black/70 px-3 py-1 text-xs text-white hover:bg-black"
                                        >
                                            Set Cover
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() =>
                                            removeExistingImage(photo.id)
                                        }
                                        className="absolute right-2 top-2 rounded-full bg-red-600/90 px-3 py-1 text-xs text-white hover:bg-red-700"
                                    >
                                        Remove
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Newly added photos */}
                {data.new_images.length > 0 && (
                    <div>
                        <h3 className="mb-3 text-sm font-medium text-[#dce7e2]">
                            New Photos
                        </h3>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                            {data.new_images.map((image, index) => (
                                <PhotoCard
                                    key={`${image.name}-${index}`}
                                    image={image}
                                    index={index}
                                    isCover={
                                        data.cover_photo_index === index
                                    }
                                    onSetCover={() =>
                                        setNewCover(index)
                                    }
                                    onRemove={() =>
                                        removeNewImage(index)
                                    }
                                />
                            ))}
                        </div>
                    </div>
                )}

                {/* Summary */}
                <p className="text-xs text-[#a9b9b3]">
                    {totalImages} / 10 images.

                    {totalImages < 4 && (
                        <span className="ml-2 text-red-400">
                            You need at least 4 photos.
                        </span>
                    )}

                    {totalImages >= 4 && (
                        <span className="ml-2 text-[#8cc9a8]">
                            Minimum photo requirement satisfied.
                        </span>
                    )}
                </p>
            </div>
        );
    }

    // -------------------------
    // ADD MODE UI
    // -------------------------

    return (
        <div className="space-y-6">
            <div className="rounded-2xl border border-dashed border-[#536c60] bg-[#101d19] p-6 text-center">
                <p className="text-sm text-[#dce7e2]">
                    Upload property images
                </p>

                <p className="mt-2 text-xs text-[#a9b9b3]">
                    Minimum 4 · Maximum 10 images
                </p>

                <label className="mt-5 inline-flex cursor-pointer rounded-full bg-[#f38c3c] px-5 py-3 text-sm font-medium text-[#321d10] hover:bg-[#ffb77d]">
                    Choose Images

                    <input
                        type="file"
                        accept="image/*"
                        multiple
                        hidden
                        onChange={(e) => {
                            addImages(e.target.files);
                            e.target.value = "";
                        }}
                    />
                </label>
            </div>

            {data.images?.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {data.images.map((image, index) => (
                        <PhotoCard
                            key={`${image.name}-${index}`}
                            image={image}
                            index={index}
                            isCover={
                                index === data.cover_photo_index
                            }
                            onSetCover={() =>
                                update("cover_photo_index", index)
                            }
                            onRemove={() => removeImage(index)}
                        />
                    ))}
                </div>
            )}

            <p className="text-xs text-[#a9b9b3]">
                {data.images?.length ?? 0} / 10 images uploaded.
                Select an image to make it your cover photo.
            </p>
        </div>
    );
}