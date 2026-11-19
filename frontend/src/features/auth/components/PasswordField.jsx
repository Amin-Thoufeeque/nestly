import { memo, useCallback, useState } from "react";

// Hoisted: created once instead of on every render.
const EyeOffIcon = (
  <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
    <path
      d="M3 3L21 21M10.6 10.6A2 2 0 0013.4 13.4M9.9 5.2A10.8 10.8 0 0112 5c5.5 0 9 7 9 7a14 14 0 01-3 3.8M6.2 6.2C4.1 7.5 3 12 3 12s3.5 7 9 7c1.3 0 2.5-.3 3.5-.8"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

const EyeIcon = (
  <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
    <path
      d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
  </svg>
);

function PasswordField({ label, name, value, onChange }) {
  const [visible, setVisible] = useState(false);

  const toggleVisible = useCallback(() => setVisible((v) => !v), []);

  return (
    <div className="min-w-0 space-y-2">
      <label
        htmlFor={`password-${name}`}
        className="block text-[11px] font-semibold tracking-wide text-[#dac2b3]"
      >
        {label}
      </label>

      <div className="relative">
        <input
          id={`password-${name}`}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder="Enter password"
          required
          minLength={8}
          className="h-[52px] w-full border border-white/[0.04] bg-[#06100e] px-4 pr-12 text-sm text-[#d9e5e1] outline-none transition placeholder:text-[#66594f] focus:border-[#e08337] focus:ring-1 focus:ring-[#e08337]/30"
        />

        <button
          type="button"
          onClick={toggleVisible}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-4 top-1/2 -translate-y-1/2 text-[#a28c7f] transition hover:text-[#ffb783]"
        >
          {visible ? EyeOffIcon : EyeIcon}
        </button>
      </div>
    </div>
  );
}

export default memo(PasswordField);