import { memo } from "react";

function RegisterInput({ label, name, value, onChange, placeholder, type = "text" }) {
  return (
    <div className="min-w-0 space-y-2">
      <label
        htmlFor={name}
        className="block text-[11px] font-semibold tracking-wide text-[#dac2b3]"
      >
        {label}
      </label>

      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required
        className="h-[52px] w-full border border-white/[0.04] bg-[#06100e] px-4 text-sm text-[#d9e5e1] outline-none transition placeholder:text-[#66594f] focus:border-[#e08337] focus:ring-1 focus:ring-[#e08337]/30"
      />
    </div>
  );
}

export default memo(RegisterInput);