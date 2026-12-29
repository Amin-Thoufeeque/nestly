import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Check,
  Heart,
  MapPin,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";

import { getPropertyDetailApi } from "../../home/api/guestPropertyApi";
import AvailabilityCalendar from "../components/AvailabilityCalendar";
import BookingSidebarCard from "../components/BookingSidebarCard";
import PhotoGallery from "../components/PhotoGallery";

function getDefaultDates() {
  const checkIn = new Date();
  checkIn.setDate(checkIn.getDate() + 1);
  const checkOut = new Date(checkIn);
  checkOut.setDate(checkOut.getDate() + 2);

  return {
    checkIn: checkIn.toISOString().slice(0, 10),
    checkOut: checkOut.toISOString().slice(0, 10),
  };
}

export default function PropertyDetailPage() {
  const { propertyId } = useParams();
  const defaults = getDefaultDates();

  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const [checkInDate, setCheckInDate] = useState(defaults.checkIn);
  const [checkOutDate, setCheckOutDate] = useState(defaults.checkOut);
  const [guestCount, setGuestCount] = useState(2);
  const [policyAccepted, setPolicyAccepted] = useState(true);

  useEffect(() => {
    let active = true;

    getPropertyDetailApi(propertyId)
      .then((data) => {
        if (!active) return;
        setProperty(data);
        setGuestCount((prev) =>
          Math.min(prev, Math.max(1, data?.max_guests || 1))
        );
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setProperty(null);
        setError(
          err?.response?.status === 404
            ? "This sanctuary could not be found or is no longer available."
            : "Unable to load sanctuary details right now."
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [propertyId]);

  const handleRefreshProperty = () => {
    getPropertyDetailApi(propertyId)
      .then((data) => setProperty(data))
      .catch(() => {});
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="space-y-6 animate-pulse">
          <div className="h-10 w-2/3 rounded-xl bg-nestly-surface" />
          <div className="h-[420px] rounded-[22px] bg-nestly-surface" />
          <div className="grid gap-8 lg:grid-cols-[1.65fr_1fr]">
            <div className="h-80 rounded-[22px] bg-nestly-surface" />
            <div className="h-80 rounded-[24px] bg-nestly-surface" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !property) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 text-center">
        <p className="text-base font-medium text-red-300">
          {error || "Property not found."}
        </p>
        <Link
          to="/home"
          className="mt-5 rounded-full bg-nestly-primary px-6 py-2.5 text-xs font-bold text-[#17201c] transition hover:bg-nestly-amber"
        >
          Back to Sanctuaries
        </Link>
      </main>
    );
  }

  const locationLabel = [
    property.locality,
    property.city_name,
    property.state_name,
  ]
    .filter(Boolean)
    .join(", ");

  const descriptionParagraphs = (property.description || "")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const amenities = Array.isArray(property.amenities) ? property.amenities : [];
  const houseRules = Array.isArray(property.house_rules)
    ? property.house_rules
    : [];

  return (
    <main className="mx-auto max-w-6xl px-5 pb-16 pt-8 text-nestly-text sm:px-8">
      {/* Header Title & Meta */}
      <header className="mb-6">
        <h1 className="font-grotesk text-3xl font-semibold tracking-tight text-[#e4ece8] sm:text-4xl lg:text-[42px]">
          {property.title}
        </h1>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-nestly-muted/80">
            <span className="inline-flex items-center gap-1 font-semibold text-nestly-amber">
              <Star size={13} className="fill-current" />
              {property.avg_rating
                ? Number(property.avg_rating).toFixed(2)
                : "New"}
              {property.review_count > 0 && (
                <span className="font-normal text-nestly-muted/70">
                  ({property.review_count} reviews)
                </span>
              )}
            </span>

            <span>·</span>

            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1 text-[11px] text-nestly-text">
              <ShieldCheck size={12} className="text-nestly-amber" />
              Verified Sanctuary
            </span>

            <span>·</span>

            <span className="inline-flex items-center gap-1">
              <MapPin size={13} className="text-nestly-amber" />
              {locationLabel}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#111d19] px-3.5 py-1.5 text-xs font-medium text-nestly-text transition hover:border-white/25"
            >
              {copied ? <Check size={13} /> : <Share2 size={13} />}
              {copied ? "Copied" : "Share"}
            </button>

            <button
              type="button"
              onClick={() => setSaved((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#111d19] px-3.5 py-1.5 text-xs font-medium text-nestly-text transition hover:border-white/25"
            >
              <Heart
                size={13}
                className={saved ? "fill-orange-400 text-orange-400" : ""}
              />
              {saved ? "Saved" : "Save"}
            </button>
          </div>
        </div>
      </header>

      {/* Bento Photo Gallery */}
      <PhotoGallery
        photos={property.photos}
        title={property.title}
        badgeText={`${property.city_name || "SANCTUARY"} · ARCHITECTURAL STAY`}
      />

      {/* Two-Column Main Content */}
      <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1.65fr_1fr]">
        {/* Left Column */}
        <div className="space-y-8">
          {/* Host & Capacity Card */}
          <section className="rounded-[22px] border border-white/[0.06] bg-[#111d19] p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-nestly-amber">
                  Private Residence Sanctuary
                </p>
                <h2 className="mt-1 font-grotesk text-xl font-medium text-nestly-text">
                  Hosted by {property.owner?.name || "Nestly Host"}
                </h2>
                <p className="mt-1 text-xs text-nestly-muted/70">
                  {property.full_address}
                </p>
              </div>

              {property.owner?.profile_picture_url ? (
                <img
                  src={property.owner.profile_picture_url}
                  alt={property.owner.name}
                  className="h-12 w-12 shrink-0 rounded-full border border-white/15 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1c2f29] font-grotesk text-base font-semibold text-nestly-amber">
                  {(property.owner?.name || "N").charAt(0).toUpperCase()}
                </div>
              )}
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#0a1513] px-4 py-3 text-center">
                <p className="font-grotesk text-lg font-semibold text-nestly-text">
                  {property.max_guests}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-nestly-muted/65">
                  Guests
                </p>
              </div>
              <div className="rounded-xl bg-[#0a1513] px-4 py-3 text-center">
                <p className="font-grotesk text-lg font-semibold text-nestly-text">
                  {property.bedrooms}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-nestly-muted/65">
                  Bedrooms · {property.beds} Beds
                </p>
              </div>
              <div className="rounded-xl bg-[#0a1513] px-4 py-3 text-center">
                <p className="font-grotesk text-lg font-semibold text-nestly-text">
                  {property.bathrooms}
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-nestly-muted/65">
                  Bathrooms
                </p>
              </div>
            </div>
          </section>

          {/* Amenities / Highlights Grid */}
          {amenities.length > 0 && (
            <section className="grid gap-3 sm:grid-cols-3">
              {amenities.slice(0, 6).map((amenity) => (
                <div
                  key={amenity.id}
                  className="rounded-[20px] border border-white/[0.06] bg-[#111d19] p-5"
                >
                  <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#1c2f29] text-nestly-amber">
                    <Sparkles size={15} />
                  </div>
                  <h3 className="font-grotesk text-sm font-medium text-nestly-text">
                    {amenity.name}
                  </h3>
                  <p className="mt-1 text-[11px] text-nestly-muted/65">
                    Included sanctuary amenity
                  </p>
                </div>
              ))}
            </section>
          )}

          {/* Description / The Sanctuary Story */}
          <section className="space-y-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-nestly-amber">
              The Sanctuary Story
            </p>
            <h2 className="font-grotesk text-2xl font-medium text-[#e4ece8]">
              About This Architectural Escape
            </h2>
            <div className="space-y-3 text-sm leading-7 text-nestly-muted/85">
              {descriptionParagraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
            </div>
          </section>

          {/* Dual-Month Interactive Availability Calendar */}
          <AvailabilityCalendar
            cityName={property.city_name}
            availabilityBlocks={property.availability_blocks}
            bookedDates={property.booked_dates}
            checkInDate={checkInDate}
            checkOutDate={checkOutDate}
            onChangeDates={(nextIn, nextOut) => {
              setCheckInDate(nextIn);
              setCheckOutDate(nextOut);
            }}
          />

          {/* House Rules */}
          <section className="rounded-[22px] border border-white/[0.06] bg-[#111d19] p-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-nestly-amber">
              Sanctuary Preservation
            </p>
            <h3 className="mt-1 font-grotesk text-xl font-medium text-nestly-text">
              House Protocols & Ground Rules
            </h3>

            {houseRules.length > 0 ? (
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {houseRules.map((rule, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-xs leading-5 text-nestly-muted/85"
                  >
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-nestly-amber" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs text-nestly-muted/70">
                Standard quiet hours and sanctuary care guidelines apply during
                your stay.
              </p>
            )}
          </section>

          {/* Reviews Summary */}
          <section className="rounded-[22px] border border-white/[0.06] bg-[#111d19] p-6">
            <div className="flex items-center gap-2 font-grotesk text-xl font-medium text-nestly-text">
              <Star size={18} className="fill-nestly-amber text-nestly-amber" />
              <span>
                {property.avg_rating
                  ? Number(property.avg_rating).toFixed(2)
                  : "New"}
                {" · "}
                {property.review_count || 0} Verified Sanctuary Stays
              </span>
            </div>
            <p className="mt-2 text-xs text-nestly-muted/70">
              {property.review_count > 0
                ? "Every guest stay is independently verified by Nestly."
                : "Be the first verified guest to review this sanctuary."}
            </p>
          </section>
        </div>

        {/* Right Sticky Booking Card */}
        <BookingSidebarCard
          property={property}
          checkInDate={checkInDate}
          checkOutDate={checkOutDate}
          guestCount={guestCount}
          policyAccepted={policyAccepted}
          onChangeCheckIn={setCheckInDate}
          onChangeCheckOut={setCheckOutDate}
          onChangeGuestCount={setGuestCount}
          onChangePolicyAccepted={setPolicyAccepted}
          onHoldChanged={handleRefreshProperty}
        />
      </div>
    </main>
  );
}
