const ResendOtp = ({ countdown, onResend,resending }) => {
  const formatTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;

    return `${minutes}:${String(remaining).padStart(2, "0")}`;
  };

  return (
    <div className="mt-7 flex items-center justify-center gap-2 text-xs">
      <span className="text-[#dac2b3]">
        Didn't receive a code?
      </span>

      <button
          type="button"
          disabled={countdown > 0 || resending}
          onClick={onResend}
          className="font-semibold text-[#ffb783] disabled:opacity-60"
        >
          {resending
            ? "Sending..."
            : countdown > 0
              ? `Resend in ${formatTime(countdown)}`
              : "Resend code"}
      </button>
    </div>
  );
};

export default ResendOtp;