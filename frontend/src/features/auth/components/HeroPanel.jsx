import { memo } from "react";
import BrandLogo from "../../shared/BrandLogo";

// Hoisted: created once, never re-allocated.
const HIGHLIGHTS = ["Stays", "Business gatherings", "Events", "Retreats"];

function HeroPanel() {
  return (
    <section className="relative flex min-h-screen flex-col justify-between overflow-hidden bg-[#0a1513] px-14 py-12">
      {/* Atmospheric gradient placeholder */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_40%_20%,rgba(27,59,54,0.65),transparent_65%),linear-gradient(160deg,#172b25_0%,#0a1513_65%)]" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#06100e] via-transparent to-black/20" />

      <div className="relative z-10">
        <BrandLogo />
      </div>

      <div className="relative z-10 max-w-2xl pb-6">
        <p className="mb-5 font-mono text-[11px] font-semibold tracking-[0.16em] text-[#ffb783]">
          REFINED ENVIRONMENTS
        </p>

        <h1 className="max-w-xl text-5xl font-semibold leading-[1.15] tracking-[-0.04em] text-[#f5f8f7] xl:text-[64px]">
          The right space for every occasion.
        </h1>

        <p className="mt-5 text-lg leading-8 text-[#abcec6]">
          List your property or book a space for the night.
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          {HIGHLIGHTS.map((item, index) => (
            <span
              key={item}
              className="flex items-center gap-2 rounded-full border border-white/[0.05] bg-white/[0.06] px-4 py-2 text-xs text-[#c0cec9]"
            >
              
                <span className="h-1.5 w-1.5 rounded-full bg-[#ffb783]" />
              
              {item}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

export default memo(HeroPanel);