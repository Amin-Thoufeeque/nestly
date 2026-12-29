
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowRight,
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Heart,
    MapPin,
    Search,
    Sparkles,
    Users,
    Waves,
    Trees,
    Mountain,
    Sun,
    Compass,
    Flame,
    ConciergeBell,
} from "lucide-react";

import BookingHoldModal from "../../bookings/components/BookingHoldModal";
import { getApprovedPropertiesApi } from "../api/guestPropertyApi";

const PAGE_SIZE = 8;
const FALLBACK_PROPERTY_IMAGE =
    "https://images.unsplash.com/photo-1510798831971-661eb04b3739?auto=format&fit=crop&w=1000&q=85";

function mapPropertyToStay(property) {
    const photos = Array.isArray(property.photos) ? property.photos : [];
    const coverPhoto = photos.find((photo) => photo.is_cover) || photos[0];
    const amenities = Array.isArray(property.amenities) ? property.amenities : [];
    const priceRupees = Math.round((property.price_per_night_paise || 0) / 100);

    return {
        id: property.id,
        name: property.title,
        region: property.locality || property.city_name || "Curated Retreat",
        location:
            [property.city_name, property.state_name].filter(Boolean).join(", ") ||
            "India",
        guests: `${property.max_guests} Guest${property.max_guests === 1 ? "" : "s"}`,
        suites: `${property.bedrooms} Bedroom${property.bedrooms === 1 ? "" : "s"}`,
        rating: property.avg_rating ? Number(property.avg_rating).toFixed(2) : "New",
        reviews: property.review_count || 0,
        price: `₹${priceRupees.toLocaleString("en-IN")}`,
        tags: amenities.slice(0, 3).map((item) => item.name).filter(Boolean),
        image: coverPhoto?.url || FALLBACK_PROPERTY_IMAGE,
    };
}

const terrains = [
    {
        eyebrow: "Coast & ocean",
        title: "Pacific Coastal Cliffs",
        count: "42 secluded properties",
        image:
            "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1000&q=85",
        icon: Waves,
    },
    {
        eyebrow: "Evergreen mountains",
        title: "Nordic Alpine & Pines",
        count: "38 secluded properties",
        image:
            "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1000&q=85",
        icon: Trees,
    },
    {
        eyebrow: "Arid & canyon",
        title: "High Desert & Red Rock",
        count: "29 secluded properties",
        image:
            "https://images.unsplash.com/photo-1509316785289-025f5b846b35?auto=format&fit=crop&w=1000&q=85",
        icon: Sun,
    },
    {
        eyebrow: "Water & woodlands",
        title: "Lakes & Mist Valleys",
        count: "35 secluded properties",
        image:
            "https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=1000&q=85",
        icon: Mountain,
    },
];

// Reusable section heading
function SectionHeading({
    eyebrow,
    title,
    description,
    action,
}) {
    return (
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
            <div>
                <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-nestly-amber">
                    {eyebrow}
                </p>

                <h2 className="font-grotesk text-2xl font-semibold tracking-tight text-nestly-text sm:text-3xl">
                    {title}
                </h2>

                {description && (
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-nestly-muted/75">
                        {description}
                    </p>
                )}
            </div>

            {action}
        </div>
    );
}

// Individual property card
function StayCard({ stay, saved, onToggleSave, onReserve }) {
    return (
        <article className="group overflow-hidden rounded-[22px] border border-white/[0.05] bg-nestly-surface transition duration-300 hover:-translate-y-1 hover:border-white/10">

            <div className="relative h-52 overflow-hidden sm:h-48">
                <Link to={`/properties/${stay.id}`} className="block h-full w-full">
                    <img
                        src={stay.image}
                        alt={stay.name}
                        className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                        loading="lazy"
                    />
                </Link>

                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />

                <span className="absolute bottom-4 left-4 rounded-full bg-black/35 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.13em] text-white backdrop-blur">
                    {stay.region}
                </span>

                <button
                    type="button"
                    onClick={() => onToggleSave(stay.id)}
                    aria-label={saved ? "Remove from saved stays" : "Save stay"}
                    className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full border border-white/20 bg-black/25 text-white backdrop-blur transition hover:bg-black/50"
                >
                    <Heart
                        size={16}
                        className={
                            saved
                                ? "fill-orange-400 text-orange-400"
                                : ""
                        }
                    />
                </button>
            </div>

            <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                    <Link
                        to={`/properties/${stay.id}`}
                        className="font-grotesk text-base font-medium text-nestly-text transition hover:text-nestly-amber"
                    >
                        {stay.name}
                    </Link>

                    <span className="shrink-0 text-xs text-nestly-amber">
                        ★ {stay.rating}
                        <span className="text-nestly-muted/50">
                            ({stay.reviews})
                        </span>
                    </span>
                </div>

                <p className="mt-1 text-xs text-nestly-muted/65">
                    {stay.location} · {stay.guests} · {stay.suites}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                    {stay.tags.map((tag) => (
                        <span
                            key={tag}
                            className="rounded-full border border-white/[0.07] bg-white/[0.035] px-2.5 py-1 text-[9px] uppercase tracking-wide text-nestly-muted/70"
                        >
                            {tag}
                        </span>
                    ))}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-3">
                    <p className="font-grotesk text-xl font-semibold text-nestly-text">
                        {stay.price}
                        <span className="ml-1 text-[10px] font-normal text-nestly-muted/60">
                            / night
                        </span>
                    </p>

                    <button
                        type="button"
                        onClick={() => onReserve(stay)}
                        className="rounded-full bg-white/[0.07] px-4 py-2 text-[11px] font-semibold text-nestly-text transition hover:bg-nestly-primary hover:text-[#14201c]"
                    >
                        Reserve
                    </button>
                </div>
            </div>
        </article>
    );
}

// Terrain category card
function TerrainCard({ terrain }) {
    const Icon = terrain.icon;

    return (
        <button
            type="button"
            className="group relative h-[270px] overflow-hidden rounded-[22px] text-left sm:h-[290px]"
        >
            <img
                src={terrain.image}
                alt={terrain.title}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
            />

            <div className="absolute inset-0 bg-gradient-to-t from-[#07110f] via-[#07110f]/15 to-black/5" />

            <div className="absolute inset-x-0 bottom-0 p-5">
                <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-black/20 text-nestly-amber backdrop-blur">
                    <Icon size={15} />
                </div>

                <p className="mb-1 text-[9px] font-bold uppercase tracking-[0.18em] text-nestly-amber">
                    {terrain.eyebrow}
                </p>

                <h3 className="font-grotesk text-xl font-medium leading-tight text-white">
                    {terrain.title}
                </h3>

                <p className="mt-2 text-xs text-white/65">
                    {terrain.count}
                </p>
            </div>
        </button>
    );
}

// Search panel
function SearchPanel({ onSearch }) {
    const [destination, setDestination] = useState("");

    const [dates, setDates] = useState(
        "Oct 14 — Oct 18 · 4 nights"
    );

    const [guests, setGuests] = useState(
        "2 Guests · 1 Space"
    );

    const handleSearch = (event) => {
        event.preventDefault();
        onSearch(destination);
    };

    return (
        <form
            onSubmit={handleSearch}
            className="grid gap-2 rounded-[22px] border border-white/[0.06] bg-[#101d1a]/95 p-2 shadow-2xl shadow-black/30 backdrop-blur-xl md:grid-cols-[1.15fr_1fr_0.8fr_auto]"
        >

            {/* Destination */}
            <label className="flex min-w-0 items-center gap-3 rounded-2xl px-3 py-3 transition hover:bg-white/[0.04]">
                <MapPin
                    size={17}
                    className="shrink-0 text-nestly-amber"
                />

                <span className="min-w-0 flex-1">
                    <span className="block text-[9px] font-bold uppercase tracking-[0.15em] text-nestly-muted/60">
                        Where
                    </span>

                    <input
                        value={destination}
                        onChange={(event) =>
                            setDestination(event.target.value)
                        }
                        placeholder="Search city, locality, or property..."
                        className="mt-1 w-full min-w-0 bg-transparent text-xs text-nestly-text outline-none placeholder:text-nestly-muted/40"
                        aria-label="Destination"
                    />
                </span>
            </label>

            {/* Dates */}
            <label className="flex min-w-0 items-center gap-3 rounded-2xl border-white/[0.06] px-3 py-3 transition hover:bg-white/[0.04] md:border-l">
                <CalendarDays
                    size={17}
                    className="shrink-0 text-nestly-amber"
                />

                <span className="min-w-0 flex-1">
                    <span className="block text-[9px] font-bold uppercase tracking-[0.15em] text-nestly-muted/60">
                        When
                    </span>

                    <input
                        value={dates}
                        onChange={(event) =>
                            setDates(event.target.value)
                        }
                        className="mt-1 w-full min-w-0 bg-transparent text-xs text-nestly-text outline-none"
                        aria-label="Dates"
                    />
                </span>
            </label>

            {/* Travelers */}
            <label className="flex min-w-0 items-center gap-3 rounded-2xl border-white/[0.06] px-3 py-3 transition hover:bg-white/[0.04] md:border-l">
                <Users
                    size={17}
                    className="shrink-0 text-nestly-amber"
                />

                <span className="min-w-0 flex-1">
                    <span className="block text-[9px] font-bold uppercase tracking-[0.15em] text-nestly-muted/60">
                        Travelers
                    </span>

                    <input
                        value={guests}
                        onChange={(event) =>
                            setGuests(event.target.value)
                        }
                        className="mt-1 w-full min-w-0 bg-transparent text-xs text-nestly-text outline-none"
                        aria-label="Travelers"
                    />
                </span>
            </label>

            {/* Search button */}
            <button
                type="submit"
                className="flex items-center justify-center gap-2 rounded-full bg-nestly-primary px-7 py-3 text-xs font-bold text-[#17201c] transition hover:bg-nestly-amber"
            >
                <Search size={14} />
                Search
            </button>
        </form>
    );
}

// AI Concierge section
function ConciergePrompt() {
    const [prompt, setPrompt] = useState("");

    const suggestions = [
        "Oceanfront brutalist villa",
        "Pine forest cabin with sauna",
        "Desert pavilion with plunge pool",
    ];

    const handleCurate = () => {
        console.log("Curate spaces:", prompt);

        // Connect your AI property-curation endpoint here.
    };

    return (
        <section className="grid gap-7 rounded-[26px] border border-white/[0.04] bg-gradient-to-br from-[#172521] to-[#111d19] p-6 shadow-xl shadow-black/10 md:grid-cols-[1fr_1.08fr] md:items-center md:p-8 lg:p-9">

            <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-nestly-primary/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.15em] text-nestly-amber">
                    <Sparkles size={11} />
                    Nestly concierge AI
                </span>

                <h2 className="mt-4 max-w-md font-grotesk text-2xl font-semibold leading-tight text-nestly-text sm:text-3xl">
                    Describe the atmosphere you are looking for.
                </h2>

                <p className="mt-3 max-w-lg text-xs leading-6 text-nestly-muted/70">
                    Skip mechanical filters. Detail your desired mood,
                    sensory details, companions, or terrain and let our
                    natural language engine curate private retreats.
                </p>
            </div>

            <div>
                <div className="rounded-[20px] border border-white/[0.07] bg-[#091411]/75 p-3">

                    <textarea
                        value={prompt}
                        onChange={(event) =>
                            setPrompt(event.target.value)
                        }
                        rows={3}
                        placeholder={'e.g. "A secluded mid-century modern pavilion on a coastal cliff with an open fireplace, heated pool, and starry skies for 4 guests."'}
                        className="w-full resize-none bg-transparent px-2 py-2 text-xs leading-6 text-nestly-text outline-none placeholder:text-nestly-muted/45"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-3">

                        <span className="flex items-center gap-1.5 text-[9px] text-nestly-muted/60">
                            <Sparkles
                                size={11}
                                className="text-nestly-amber"
                            />
                            Aesthetic matching active
                        </span>

                        <button
                            type="button"
                            onClick={handleCurate}
                            className="inline-flex items-center gap-2 rounded-full bg-nestly-primary px-4 py-2.5 text-[10px] font-bold text-[#17201c] transition hover:bg-nestly-amber"
                        >
                            Curate spaces with AI
                            <ArrowRight size={12} />
                        </button>
                    </div>
                </div>

                {/* Prompt suggestions */}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                    <span className="mr-1 text-[9px] font-bold uppercase tracking-widest text-nestly-muted/45">
                        Try:
                    </span>

                    {suggestions.map((suggestion) => (
                        <button
                            type="button"
                            key={suggestion}
                            onClick={() => setPrompt(suggestion)}
                            className="rounded-full border border-white/[0.07] px-3 py-1.5 text-[9px] text-nestly-muted/65 transition hover:border-nestly-primary/50 hover:text-nestly-amber"
                        >
                            "{suggestion}"
                        </button>
                    ))}
                </div>
            </div>
        </section>
    );
}

// Benefits section
function Benefits() {
    const benefits = [
        {
            icon: Compass,
            title: "Architectural Integrity",
            text: "Every listing is designed by acclaimed architects or landscape designers, curated for light, silence, and environmental harmony.",
        },
        {
            icon: Flame,
            title: "Single-Night Flexibility",
            text: "Rare wilderness architecture bookable for impromptu overnight escapes without mandatory weeklong block restrictions.",
        },
        {
            icon: ConciergeBell,
            title: "Arrival Host Concierge",
            text: "Private check-in coordination, stocked local hearth provisions, and 24/7 dedicated satellite concierge support.",
        },
    ];

    return (
        <section className="grid gap-7 rounded-[24px] border border-white/[0.04] bg-[#13211d] p-6 md:grid-cols-3 md:gap-5 md:p-8">

            {benefits.map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex gap-4">

                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#24443c] text-nestly-amber">
                        <Icon size={17} />
                    </div>

                    <div>
                        <h3 className="font-grotesk text-sm font-medium text-nestly-text">
                            {title}
                        </h3>

                        <p className="mt-2 text-[10px] leading-5 text-nestly-muted/65">
                            {text}
                        </p>
                    </div>
                </div>
            ))}
        </section>
    );
}

// Main Nestly homepage
export default function HomePage() {
    const [properties, setProperties] = useState([]);
    const [totalCount, setTotalCount] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [searchQuery, setSearchQuery] = useState("");
    const [loadingProperties, setLoadingProperties] = useState(true);
    const [propertiesError, setPropertiesError] = useState("");
    const [reloadTick, setReloadTick] = useState(0);

    const [savedStays, setSavedStays] = useState([]);
    const [selectedStayForHold, setSelectedStayForHold] = useState(null);

    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

    useEffect(() => {
        let active = true;

        getApprovedPropertiesApi({
            page: currentPage,
            pageSize: PAGE_SIZE,
            search: searchQuery,
        })
            .then((data) => {
                if (!active) return;
                const items = Array.isArray(data?.results) ? data.results : [];
                setProperties(items.map(mapPropertyToStay));
                setTotalCount(Number(data?.count || 0));
                setPropertiesError("");
            })
            .catch(() => {
                if (!active) return;
                setProperties([]);
                setTotalCount(0);
                setPropertiesError(
                    "Unable to load approved sanctuaries right now."
                );
            })
            .finally(() => {
                if (active) {
                    setLoadingProperties(false);
                }
            });

        return () => {
            active = false;
        };
    }, [currentPage, searchQuery, reloadTick]);

    const handlePageChange = (nextPage) => {
        if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) {
            return;
        }
        setLoadingProperties(true);
        setCurrentPage(nextPage);
    };

    const handleSearchSubmit = (query) => {
        setLoadingProperties(true);
        setCurrentPage(1);
        setSearchQuery(query.trim());
    };

    // Save / unsave properties
    const toggleSaved = (id) => {
        setSavedStays((current) =>
            current.includes(id)
                ? current.filter((item) => item !== id)
                : [...current, id]
        );
    };

    return (
        <main className="min-h-screen overflow-hidden bg-nestly-bg text-nestly-text">

            {/* HERO SECTION */}

            <section className="relative isolate min-h-[690px] overflow-hidden sm:min-h-[720px] lg:min-h-[760px]">

                <img
                    src="https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=2200&q=90"
                    alt="Contemporary architectural retreat overlooking a dramatic landscape"
                    className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
                />

                <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#07110f]/90 via-[#07110f]/55 to-[#07110f]/15" />

                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-nestly-bg via-transparent to-[#07110f]/20" />

                <div className="mx-auto flex min-h-[690px] max-w-[1440px] flex-col justify-end px-5 pb-12 pt-28 sm:min-h-[720px] sm:px-8 sm:pb-14 lg:min-h-[760px] lg:px-12 lg:pb-16">


                    {/* Hero content */}

                    <div className="max-w-3xl">

                        <p className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-nestly-amber">
                            <span className="h-1.5 w-1.5 rounded-full bg-nestly-primary" />
                            Secluded architectural escapes
                        </p>

                        <h1 className="font-grotesk text-4xl font-semibold leading-[1.05] tracking-[-0.045em] text-[#e4ece8] sm:text-5xl md:text-6xl lg:text-[68px]">
                            Find extraordinary spaces for the night.
                        </h1>

                        <p className="mt-4 max-w-xl text-sm leading-6 text-white/65 sm:text-base">
                            Handpicked architectural retreats, coastal
                            sanctuaries, and serene hideaways across
                            iconic landscapes.
                        </p>
                    </div>

                    {/* Search panel */}

                    <div className="mt-8 max-w-5xl">
                        <SearchPanel onSearch={handleSearchSubmit} />
                    </div>
                </div>
            </section>

            {/* MAIN CONTENT */}

            <div className="mx-auto max-w-[1440px] space-y-16 px-5 pb-12 sm:space-y-20 sm:px-8 lg:space-y-24 lg:px-12">

                {/* AI CONCIERGE */}

                <ConciergePrompt />

                {/* CURATED SANCTUARIES */}

                <section id="sanctuaries">
                    <SectionHeading
                        eyebrow="Architectural portfolio"
                        title="Curated Sanctuaries"
                        description="Each retreat is individually verified for acoustic privacy, architectural integrity, and dark-sky wilderness."
                        action={
                            totalCount > 0 ? (
                                <span className="text-xs font-medium text-nestly-amber">
                                    {totalCount} approved{" "}
                                    {totalCount === 1 ? "sanctuary" : "sanctuaries"}
                                </span>
                            ) : null
                        }
                    />

                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                        {loadingProperties ? (
                            Array.from({ length: 4 }).map((_, index) => (
                                <div
                                    key={index}
                                    className="h-[370px] animate-pulse rounded-[22px] border border-white/[0.05] bg-nestly-surface"
                                />
                            ))
                        ) : propertiesError ? (
                            <div className="col-span-full flex flex-col items-center gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-8 text-center">
                                <p className="text-sm text-red-300">
                                    {propertiesError}
                                </p>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLoadingProperties(true);
                                        setReloadTick((tick) => tick + 1);
                                    }}
                                    className="rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-nestly-text transition hover:bg-white/20"
                                >
                                    Retry
                                </button>
                            </div>
                        ) : properties.length ? (
                            properties.map((stay) => (
                                <StayCard
                                    key={stay.id}
                                    stay={stay}
                                    saved={savedStays.includes(stay.id)}
                                    onToggleSave={toggleSaved}
                                    onReserve={setSelectedStayForHold}
                                />
                            ))
                        ) : (
                            <div className="col-span-full rounded-2xl border border-white/[0.07] p-8 text-center">
                                <p className="text-sm text-nestly-muted/70">
                                    {searchQuery
                                        ? `No approved sanctuaries matched "${searchQuery}".`
                                        : "No approved sanctuaries available yet."}
                                </p>
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => handleSearchSubmit("")}
                                        className="mt-3 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-nestly-amber transition hover:bg-white/20"
                                    >
                                        Clear search
                                    </button>
                                )}
                            </div>
                        )}

                    </div>

                    {!loadingProperties && !propertiesError && totalCount > 0 && (
                        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.07] pt-6">
                            <p className="text-xs text-nestly-muted/70">
                                Showing{" "}
                                <span className="font-semibold text-nestly-text">
                                    {(currentPage - 1) * PAGE_SIZE + 1}
                                </span>
                                –
                                <span className="font-semibold text-nestly-text">
                                    {Math.min(currentPage * PAGE_SIZE, totalCount)}
                                </span>{" "}
                                of{" "}
                                <span className="font-semibold text-nestly-text">
                                    {totalCount}
                                </span>{" "}
                                sanctuaries
                            </p>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => handlePageChange(currentPage - 1)}
                                    disabled={currentPage <= 1}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-nestly-surface px-3.5 py-2 text-xs font-medium text-nestly-text transition hover:border-nestly-primary/60 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <ChevronLeft size={14} />
                                    Previous
                                </button>

                                {Array.from({ length: totalPages }, (_, index) => index + 1).map(
                                    (pageNum) => (
                                        <button
                                            key={pageNum}
                                            type="button"
                                            onClick={() => handlePageChange(pageNum)}
                                            aria-current={
                                                pageNum === currentPage ? "page" : undefined
                                            }
                                            className={`h-9 min-w-[36px] rounded-full px-3 text-xs font-semibold transition ${
                                                pageNum === currentPage
                                                    ? "bg-nestly-primary text-[#14201c]"
                                                    : "border border-white/10 bg-nestly-surface text-nestly-muted hover:border-white/25 hover:text-white"
                                            }`}
                                        >
                                            {pageNum}
                                        </button>
                                    )
                                )}

                                <button
                                    type="button"
                                    onClick={() => handlePageChange(currentPage + 1)}
                                    disabled={currentPage >= totalPages}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-nestly-surface px-3.5 py-2 text-xs font-medium text-nestly-text transition hover:border-nestly-primary/60 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    Next
                                    <ChevronRight size={14} />
                                </button>
                            </div>
                        </div>
                    )}
                </section>

                {/* TERRAIN AND REGION */}

                <section id="terrain">
                    <SectionHeading
                        eyebrow="Atmospheric terrains"
                        title="Explore by Terrain & Region"
                        description="From dramatic coastal sea cliffs to quiet pine woodlands and arid canyon valleys."
                    />

                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        {terrains.map((terrain) => (
                            <TerrainCard
                                key={terrain.title}
                                terrain={terrain}
                            />
                        ))}
                    </div>
                </section>

                {/* BENEFITS */}

                <Benefits />
            </div>

            {/* FOOTER */}

            <footer className="mt-16 border-t border-white/[0.06] bg-[#07110f]">

                <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-5 py-7 text-[10px] text-nestly-muted/55 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">

                    <div className="flex items-center gap-3">

                        <span className="grid h-8 w-8 place-items-center rounded-full bg-[#24443c] text-nestly-amber">
                            <ConciergeBell size={15} />
                        </span>

                        <span className="font-grotesk text-sm font-semibold tracking-wide text-nestly-text">
                            NESTLY
                        </span>

                        <span>
                            © 2026 Nestly Sanctuaries Inc. Quiet luxury in nature.
                        </span>
                    </div>

                    <div className="flex flex-wrap gap-x-6 gap-y-2">

                        <a
                            href="#sanctuaries"
                            className="transition hover:text-nestly-amber"
                        >
                            Curated Sanctuaries
                        </a>

                        <a
                            href="#terrain"
                            className="transition hover:text-nestly-amber"
                        >
                            Wild Architecture
                        </a>

                        <a
                            href="/privacy"
                            className="transition hover:text-nestly-amber"
                        >
                            Privacy Policy
                        </a>

                        <a
                            href="/terms"
                            className="transition hover:text-nestly-amber"
                        >
                            Terms of Stay
                        </a>
                    </div>
                </div>
            </footer>

            {selectedStayForHold && (
                <BookingHoldModal
                    stay={selectedStayForHold}
                    onClose={() => setSelectedStayForHold(null)}
                />
            )}
        </main>
    );
}
