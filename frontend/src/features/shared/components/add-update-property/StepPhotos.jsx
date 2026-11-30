import PhotoCard from "./shared/PhotoCard";

export default function StepPhotos({ data, update }) {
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

            {data.images.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {data.images.map((image, index) => (
                        <PhotoCard
                            key={`${image.name}-${index}`}
                            image={image}
                            index={index}
                            isCover={index === data.cover_photo_index}
                            onSetCover={() =>
                                update("cover_photo_index", index)
                            }
                            onRemove={() => removeImage(index)}
                        />
                    ))}
                </div>
            )}

            <p className="text-xs text-[#a9b9b3]">
                {data.images.length} / 10 images uploaded.
                Select an image to make it your cover photo.
            </p>
        </div>
    );
}