import { useState } from "react";
import { ChevronLeft, ChevronRight, Grid2X2, X } from "lucide-react";

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1510798831971-661eb04b3739?auto=format&fit=crop&w=1200&q=85";

export default function PhotoGallery({ photos = [], title, badgeText }) {
  const [lightboxIndex, setLightboxIndex] = useState(null);

  const orderedPhotos = [...photos].sort((a, b) => {
    if (a.is_cover && !b.is_cover) return -1;
    if (!a.is_cover && b.is_cover) return 1;
    return (a.display_order || 0) - (b.display_order || 0);
  });

  const galleryImages =
    orderedPhotos.length > 0
      ? orderedPhotos.map((p) => p.url).filter(Boolean)
      : [FALLBACK_IMAGE];

  const heroImage = galleryImages[0];
  const sideImages = galleryImages.slice(1, 5);

  const openLightbox = (index) => setLightboxIndex(index);
  const closeLightbox = () => setLightboxIndex(null);

  const showPrev = () =>
    setLightboxIndex((idx) =>
      idx === 0 ? galleryImages.length - 1 : idx - 1
    );

  const showNext = () =>
    setLightboxIndex((idx) =>
      idx === galleryImages.length - 1 ? 0 : idx + 1
    );

  return (
    <>
      <div className="relative grid gap-2.5 overflow-hidden rounded-[22px] md:h-[440px] md:grid-cols-4 md:grid-rows-2">
        {/* Hero photo */}
        <button
          type="button"
          onClick={() => openLightbox(0)}
          className="group relative h-[280px] w-full overflow-hidden text-left md:col-span-2 md:row-span-2 md:h-full"
        >
          <img
            src={heroImage}
            alt={title}
            className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/15" />

          {badgeText && (
            <span className="absolute left-4 top-4 inline-flex items-center gap-2 rounded-full bg-black/50 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-nestly-text backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-nestly-amber" />
              {badgeText}
            </span>
          )}
        </button>

        {/* Up to 4 side photos */}
        {Array.from({ length: 4 }).map((_, idx) => {
          const imgSrc = sideImages[idx];
          const isLastTile = idx === 3;

          if (!imgSrc) {
            return (
              <div
                key={idx}
                className="hidden h-full w-full bg-[#111d19] md:block"
              />
            );
          }

          return (
            <div
              key={idx}
              className="group relative hidden h-full w-full overflow-hidden md:block"
            >
              <button
                type="button"
                onClick={() => openLightbox(idx + 1)}
                className="h-full w-full"
              >
                <img
                  src={imgSrc}
                  alt={`${title} view ${idx + 2}`}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  loading="lazy"
                />
              </button>

              {isLastTile && galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={() => openLightbox(0)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-xl border border-white/15 bg-black/65 px-3.5 py-2 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-black/85"
                >
                  <Grid2X2 size={13} />
                  View all {galleryImages.length} photos
                </button>
              )}
            </div>
          );
        })}

        {/* Mobile view-all button */}
        {galleryImages.length > 1 && (
          <button
            type="button"
            onClick={() => openLightbox(0)}
            className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/65 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md md:hidden"
          >
            <Grid2X2 size={13} />
            {galleryImages.length} photos
          </button>
        )}
      </div>

      {/* Lightbox modal */}
      {lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Property photo gallery"
        >
          <button
            type="button"
            onClick={closeLightbox}
            aria-label="Close gallery"
            className="absolute right-5 top-5 rounded-full bg-white/10 p-2.5 text-white transition hover:bg-white/20"
          >
            <X size={18} />
          </button>

          {galleryImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={showPrev}
                aria-label="Previous photo"
                className="absolute left-4 rounded-full bg-white/10 p-3 text-white transition hover:bg-white/20"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={showNext}
                aria-label="Next photo"
                className="absolute right-4 rounded-full bg-white/10 p-3 text-white transition hover:bg-white/20"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}

          <div className="flex max-h-[85vh] max-w-4xl flex-col items-center gap-3">
            <img
              src={galleryImages[lightboxIndex]}
              alt={`${title} ${lightboxIndex + 1}`}
              className="max-h-[78vh] w-auto rounded-2xl object-contain"
            />
            <span className="text-xs text-nestly-muted">
              {lightboxIndex + 1} / {galleryImages.length}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
