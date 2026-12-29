import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

function toIsoDate(year, monthIndex, day) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getTodayIso() {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function formatShortDate(iso) {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
  });
}

function expandDateRange(checkInIso, checkOutIso) {
  if (!checkInIso || !checkOutIso || checkOutIso <= checkInIso) {
    return [];
  }

  const dates = [];
  const [y, m, d] = checkInIso.split("-").map(Number);
  const cursor = new Date(Date.UTC(y, m - 1, d));
  const [ey, em, ed] = checkOutIso.split("-").map(Number);
  const end = new Date(Date.UTC(ey, em - 1, ed));

  while (cursor < end) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function MonthGrid({
  year,
  monthIndex,
  todayIso,
  blockedSet,
  confirmedSet,
  holdSet,
  checkInDate,
  checkOutDate,
  onSelectDate,
}) {
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthLabel = new Date(year, monthIndex, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const cells = [];
  for (let i = 0; i < firstDayOfWeek; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(day);
  }

  return (
    <div>
      <h4 className="mb-4 text-center font-grotesk text-sm font-medium text-nestly-text">
        {monthLabel}
      </h4>

      <div className="mb-2 grid grid-cols-7 text-center text-[10px] font-bold tracking-wider text-nestly-muted/50">
        {WEEKDAYS.map((wd) => (
          <span key={wd}>{wd}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
        {cells.map((day, idx) => {
          if (!day) {
            return <span key={`empty-${idx}`} />;
          }

          const iso = toIsoDate(year, monthIndex, day);
          const isPast = iso < todayIso;
          const isConfirmed = confirmedSet.has(iso);
          const isHeld = holdSet.has(iso);
          const isBlocked = blockedSet.has(iso);
          const isDisabled = isPast || isConfirmed || isHeld || isBlocked;

          const isStart = iso === checkInDate;
          const isEnd = iso === checkOutDate;
          const isInRange =
            checkInDate &&
            checkOutDate &&
            iso > checkInDate &&
            iso < checkOutDate;

          let cellStyle =
            "text-nestly-text hover:bg-white/10 rounded-full";
          let title = undefined;

          if (isConfirmed) {
            cellStyle =
              "rounded-full bg-red-500/15 text-red-300/75 line-through cursor-not-allowed";
            title = "Booked";
          } else if (isHeld) {
            cellStyle =
              "rounded-full border border-amber-400/40 bg-amber-500/15 text-amber-200/85 cursor-not-allowed";
            title = "Temporarily on hold";
          } else if (isPast || isBlocked) {
            cellStyle =
              "text-nestly-muted/25 line-through cursor-not-allowed";
            title = isBlocked ? "Unavailable" : undefined;
          } else if (isStart || isEnd) {
            cellStyle =
              "bg-[#e08337] font-bold text-[#17201c] rounded-full";
          } else if (isInRange) {
            cellStyle = "bg-[#e08337]/25 text-[#ffb783] rounded-none";
          }

          return (
            <button
              key={iso}
              type="button"
              disabled={isDisabled}
              title={title}
              onClick={() => onSelectDate(iso)}
              className={`mx-auto flex h-8 w-8 items-center justify-center transition ${cellStyle}`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function AvailabilityCalendar({
  cityName,
  availabilityBlocks = [],
  bookedDates = [],
  checkInDate,
  checkOutDate,
  onChangeDates,
}) {
  const today = new Date();
  const [baseMonth, setBaseMonth] = useState({
    year: today.getFullYear(),
    month: today.getMonth(),
  });

  const todayIso = getTodayIso();

  const { blockedSet, confirmedSet, holdSet, unavailableSet } = useMemo(() => {
    const blocked = new Set(
      availabilityBlocks.map((item) => item.blocked_date).filter(Boolean)
    );
    const confirmed = new Set();
    const hold = new Set();

    bookedDates.forEach((range) => {
      const nights = expandDateRange(
        range.check_in_date,
        range.check_out_date
      );
      nights.forEach((night) => {
        if (range.status === "CONFIRMED") {
          confirmed.add(night);
        } else if (range.status === "HOLD") {
          hold.add(night);
        }
      });
    });

    const unavailable = new Set([...blocked, ...confirmed, ...hold]);
    return {
      blockedSet: blocked,
      confirmedSet: confirmed,
      holdSet: hold,
      unavailableSet: unavailable,
    };
  }, [availabilityBlocks, bookedDates]);

  const secondMonth =
    baseMonth.month === 11
      ? { year: baseMonth.year + 1, month: 0 }
      : { year: baseMonth.year, month: baseMonth.month + 1 };

  const handlePrevMonth = () => {
    setBaseMonth((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setBaseMonth((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  };

  const handleSelectDate = (iso) => {
    if (!checkInDate || (checkInDate && checkOutDate)) {
      onChangeDates(iso, "");
      return;
    }

    if (iso <= checkInDate) {
      onChangeDates(iso, "");
      return;
    }

    const hasUnavailableInRange = Array.from(unavailableSet).some(
      (dateStr) => dateStr >= checkInDate && dateStr < iso
    );
    if (hasUnavailableInRange) {
      onChangeDates(iso, "");
      return;
    }

    onChangeDates(checkInDate, iso);
  };

  const nights =
    checkInDate && checkOutDate
      ? Math.max(
          0,
          Math.round(
            (Date.parse(checkOutDate) - Date.parse(checkInDate)) / 86400000
          )
        )
      : 0;

  return (
    <section className="rounded-[22px] border border-white/[0.06] bg-[#111d19] p-6">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-nestly-amber">
            Sanctuary Availability
          </p>
          <h3 className="mt-1 font-grotesk text-xl font-medium text-nestly-text">
            Select Arrival in {cityName || "Sanctuary"}
          </h3>
        </div>

        {checkInDate && checkOutDate && (
          <span className="inline-flex items-center gap-2 rounded-full bg-white/[0.05] px-3 py-1.5 text-[11px] text-nestly-amber">
            <span className="h-1.5 w-1.5 rounded-full bg-nestly-amber" />
            Selected: {formatShortDate(checkInDate)} —{" "}
            {formatShortDate(checkOutDate)} ({nights} nights)
          </span>
        )}
      </div>

      <div className="relative">
        <div className="mb-2 flex items-center justify-between">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Previous month"
            className="rounded-full p-1.5 text-nestly-muted transition hover:bg-white/10 hover:text-white"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Next month"
            className="rounded-full p-1.5 text-nestly-muted transition hover:bg-white/10 hover:text-white"
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          <MonthGrid
            year={baseMonth.year}
            monthIndex={baseMonth.month}
            todayIso={todayIso}
            blockedSet={blockedSet}
            confirmedSet={confirmedSet}
            holdSet={holdSet}
            checkInDate={checkInDate}
            checkOutDate={checkOutDate}
            onSelectDate={handleSelectDate}
          />
          <MonthGrid
            year={secondMonth.year}
            monthIndex={secondMonth.month}
            todayIso={todayIso}
            blockedSet={blockedSet}
            confirmedSet={confirmedSet}
            holdSet={holdSet}
            checkInDate={checkInDate}
            checkOutDate={checkOutDate}
            onSelectDate={handleSelectDate}
          />
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.06] pt-4 text-[11px] text-nestly-muted/70">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#e08337]" />
            Selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full border border-amber-400/50 bg-amber-500/20" />
            On Hold
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-500/30" />
            Booked
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            Blocked
          </span>
        </div>

        {(checkInDate || checkOutDate) && (
          <button
            type="button"
            onClick={() => onChangeDates("", "")}
            className="font-semibold text-nestly-amber hover:underline"
          >
            Clear dates
          </button>
        )}
      </div>
    </section>
  );
}
