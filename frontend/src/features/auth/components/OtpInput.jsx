
const OtpInput = ({ otp, setOtp, inputRefs, setError }) => {
  const handleChange = (value, index) => {
    if (!/^\d*$/.test(value)) return;

    const digit = value.slice(-1);
    const updatedOtp = [...otp];

    updatedOtp[index] = digit;

    setOtp(updatedOtp);
    setError("");

    if (digit && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (e, index) => {
    if (
      e.key === "Backspace" &&
      !otp[index] &&
      index > 0
    ) {
      inputRefs.current[index - 1]?.focus();
    }

    if (e.key === "ArrowLeft" && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    }

    if (e.key === "ArrowRight" && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();

    const pastedOtp = e.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);

    if (!pastedOtp) return;

    const updatedOtp = [...otp];

    pastedOtp.split("").forEach((digit, index) => {
      updatedOtp[index] = digit;
    });

    setOtp(updatedOtp);
    setError("");

    const nextIndex = Math.min(pastedOtp.length, 5);

    inputRefs.current[nextIndex]?.focus();
  };

  return (
    <div
      className="
        mt-6 flex w-full items-center justify-center
        gap-2
        sm:mt-7 sm:gap-3
      "
    >
      {otp.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Verification digit ${index + 1}`}
          maxLength={1}
          value={digit}
          onChange={(e) => handleChange(e.target.value, index)}
          onKeyDown={(e) => handleKeyDown(e, index)}
          onPaste={handlePaste}
          className="
            h-12 w-10 min-w-0 flex-1
            max-w-[42px]
            rounded-lg
            border border-white/[0.06]
            bg-[#0d1916]
            text-center text-xl font-semibold
            text-[#d9e5e1]
            outline-none
            transition-all duration-200

            focus:border-[#e08337]
            focus:bg-[#212c2a]
            focus:ring-2
            focus:ring-[#e08337]/20

            sm:h-14 sm:max-w-[48px]
            sm:rounded-xl sm:text-2xl
          "
        />
      ))}
    </div>
  );
};

export default OtpInput;
