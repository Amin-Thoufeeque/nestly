import { useState,useRef } from "react";


const RowsPerPageDropdown = ({ pageSize, setPageSize, setPage }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);

  const buttonRef = useRef(null);

  const options = [6, 10, 20, 50];

  const handleToggle = () => {
    if (isOpen) {
      setIsOpen(false);
      return;
    }

    const rect = buttonRef.current?.getBoundingClientRect();

    if (rect) {
      // Estimate the menu height and check available space
      const estimatedMenuHeight = options.length * 44 + 8;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;

      setOpenUpward(
        spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow
      );
    }

    setIsOpen(true);
  };

  return (
    <div className="relative flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-start">
      <label className="whitespace-nowrap text-sm text-[#c4b3a7]">
        Rows per page
      </label>

      {/* Dropdown trigger */}
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className="flex h-10 min-w-[65px] items-center justify-center gap-2
        rounded-full border border-[#ffb77f] bg-[#1b2a25]
        px-4 text-sm text-[#dce5df]
        transition hover:bg-[#22352d] focus:outline-none
        focus:ring-2 focus:ring-[#ffb77f]/30"
      >
        {pageSize}

        <svg
          className={`h-4 w-4 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {/* Dropdown menu */}
      {isOpen && (
        <>
          {/* Click outside */}
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />

          <div
            role="listbox"
            className={`absolute right-0 z-50
            min-w-[90px] overflow-hidden rounded-xl
            border border-[#40534a] bg-[#14231e]
            p-1 shadow-xl
            ${
              openUpward
                ? "bottom-full mb-2"
                : "top-full mt-2"
            }`}
          >
            {options.map((size) => (
              <button
                key={size}
                type="button"
                role="option"
                aria-selected={pageSize === size}
                onClick={() => {
                  setPageSize(size);
                  setPage(1);
                  setIsOpen(false);
                }}
                className={`flex w-full items-center justify-between
                rounded-lg px-3 py-2.5 text-sm transition
                ${
                  pageSize === size
                    ? "bg-[#ffb77f] text-[#14231e]"
                    : "text-[#dce5df] hover:bg-[#253a31]"
                }`}
              >
                {size}

                {pageSize === size && (
                  <span className="font-semibold">✓</span>
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
};



// --------------------------------------------------
// MAIN PAGINATION COMPONENT
// --------------------------------------------------
const UserPagination = ({
  page,
  setPage,
  pageSize,
  setPageSize,
  count,
  totalPages,
}) => {
  // Calculate displayed records
  const firstItem = count === 0 ? 0 : (page - 1) * pageSize + 1;

  const lastItem = Math.min(page * pageSize, count);

  // Generate page numbers
  const getPageNumbers = () => {
    const pages = [];

    for (let i = 1; i <= totalPages; i++) {
      pages.push(i);
    }

    return pages;
  };

  const pageNumbers = getPageNumbers();

  return (
    <div
      className="flex flex-col gap-6 border-t border-[#24352e]
      px-4 py-5 sm:px-6 sm:py-6 lg:flex-row lg:items-center
      lg:justify-between"
    >
      {/* --------------------------------------------------
          INFORMATION + ROWS PER PAGE
      -------------------------------------------------- */}
      <div
        className="flex flex-col gap-4 text-sm text-[#c4b3a7]
        sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-6"
      >
        {/* Showing records */}
        <p className="whitespace-nowrap">
          Showing{" "}
          <span className="font-semibold text-[#dce5df]">
            {firstItem}–{lastItem}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-[#dce5df]">
            {count}
          </span>{" "}
          accounts
        </p>

        {/* Rows per page */}
        <RowsPerPageDropdown
          pageSize={pageSize}
          setPageSize={setPageSize}
          setPage={setPage}
        />
      </div>

      {/* --------------------------------------------------
          PAGE NAVIGATION
      -------------------------------------------------- */}
      <div className="flex items-center justify-center gap-2 sm:justify-start">
        {/* Previous */}
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage((prev) => Math.max(prev - 1, 1))}
          className="flex h-10 w-10 items-center justify-center
          rounded-full text-[#c4b3a7] transition
          hover:bg-[#1b2a25] disabled:cursor-not-allowed
          disabled:opacity-30"
          aria-label="Previous page"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>

        {/* Page numbers */}
        {pageNumbers.map((pageNumber) => (
          <button
            key={pageNumber}
            type="button"
            onClick={() => setPage(pageNumber)}
            aria-current={page === pageNumber ? "page" : undefined}
            className={`flex h-10 min-w-[40px] items-center
            justify-center rounded-full px-3 text-sm transition
            ${
              page === pageNumber
                ? "bg-[#ffb77f] text-[#14231e] font-semibold"
                : "text-[#dce5df] hover:bg-[#1b2a25]"
            }`}
          >
            {pageNumber}
          </button>
        ))}

        {/* Next */}
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() =>
            setPage((prev) => Math.min(prev + 1, totalPages))
          }
          className="flex h-10 w-10 items-center justify-center
          rounded-full text-[#c4b3a7] transition
          hover:bg-[#1b2a25] disabled:cursor-not-allowed
          disabled:opacity-30"
          aria-label="Next page"
        >
          <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default UserPagination;