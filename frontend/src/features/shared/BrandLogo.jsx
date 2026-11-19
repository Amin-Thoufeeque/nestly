export default function BrandLogo() {
  return (
    <a href="/" className="flex items-center gap-3">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#544338] bg-[#172220] text-[#ffb783]">
        <svg viewBox="0 0 24 24" fill="none" className="h-6 w-6">
          <path
            d="M3 11.5L12 4L21 11.5M6 10.5V19H18V10.5M10 19V14H14V19"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div>
        <p className="text-xl font-semibold leading-tight text-[#f5f8f7]">
          Nestly
        </p>
        <p className="text-[9px] font-semibold tracking-[0.16em] text-[#abcec6]">
          ATMOSPHERIC LIVING
        </p>
      </div>
    </a>
  );
}