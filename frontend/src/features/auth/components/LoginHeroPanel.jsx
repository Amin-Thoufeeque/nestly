
import { memo } from "react";
import BrandLogo from "../../shared/BrandLogo";

const CATEGORIES = [
  "STAYS",
  "BUSINESS GATHERINGS",
  "EVENTS",
  "RETREATS",
];

function LoginHeroPanel() {
  return (
    <section className="relative hidden min-h-screen flex-col justify-between overflow-hidden bg-[#0a1513] px-14 py-12 lg:flex">

      {/* Add background image here when its path is available */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_40%_25%,rgba(27,59,54,0.65),transparent_65%),linear-gradient(160deg,#172b25,#0a1513)]" />

      <div className="absolute inset-0 bg-gradient-to-t from-[#06100e]/90 via-transparent to-black/20" />

      <div className="relative z-10">
        <BrandLogo />
      </div>

      <div className="relative z-10 max-w-xl pb-7">
        <div className="mb-7 flex flex-wrap gap-3">
          {CATEGORIES.map((item, index) => (
            <span
              key={item}
              className="flex items-center gap-2 rounded-full border border-white/[0.06] bg-[#182722]/80 px-4 py-2 text-[10px] font-semibold tracking-wide text-[#cbb9aa]"
            >
              {index === 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-[#ffb783]" />
              )}
              {item}
            </span>
          ))}
        </div>

        <h1 className="text-4xl font-semibold leading-[1.2] tracking-tight text-[#e2ece7] xl:text-[44px]">
          Welcome back to your{" "}
          <span className="font-normal italic text-[#ffb783]">
            quiet space.
          </span>
        </h1>

        <p className="mt-4 max-w-md text-sm leading-7 text-[#b4c4bc]">
          Access your booked spaces, tailored reservations, and private
          wilderness architectural listings.
        </p>

        <div className="mt-12 flex flex-wrap items-center gap-x-8 gap-y-3 text-[10px] font-semibold tracking-[0.12em] text-[#aabbb2]">
          <span className="flex items-center gap-2">
            <span className="text-[#ffb783]">⌖</span>
            BIG SUR COAST SANCTUARY · VILLA IX
          </span>
          <span className="text-[#817c6f]">
            PRIVATE ACCESS ONLY
          </span>
        </div>
      </div>
    </section>
  );
}

export default memo(LoginHeroPanel);
