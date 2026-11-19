const VerificationHeader = ({ email }) => {
  return (
    <>
      {/* Logo */}
      <div className="mb-3 flex items-center justify-center gap-2">
        <svg
          viewBox="0 0 28 28"
          className="h-7 w-7 text-[#ffb783]"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2 13.5 14 4l12 9.5" />
          <path d="M6.5 11v12h15V11" />
          <path d="M12 23v-6h4v6" />
        </svg>

        <span className="text-lg font-semibold text-[#d9e5e1]">
          Nestly
        </span>
      </div>

      {/* Lock icon */}
      <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-[#212c2a] shadow-lg">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5 text-[#ffb783]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <rect x="5" y="10" width="14" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 1 1 8 0v3" />
          <path d="M12 14v3" />
        </svg>
      </div>

      {/* Heading */}
      <div className="text-center">
        <h1 className="text-[21px] font-semibold tracking-tight text-[#d9e5e1]">
          Enter verification code
        </h1>

        <p className="mt-1 text-[13px] leading-6 text-[#dac2b3]">
          We sent a 6-digit code to{" "}
          <span className="font-medium text-[#d9e5e1]">
            {email}
          </span>.
          <br />
          Enter it below to confirm your identity.
        </p>
      </div>
    </>
  );
};

export default VerificationHeader;