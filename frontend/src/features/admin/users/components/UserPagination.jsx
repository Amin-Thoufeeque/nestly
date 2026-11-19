import { ChevronRight,ChevronLeft } from "lucide-react";
export default function UserPagination({
  count,
  firstItem,
  lastItem,
  page,
  pageSize,
  setPageSize,
  pageSizeOptions,
  totalPages,
  pageNumbers,
  loading,
  setPage,
}) {
  return (
    <footer className="flex flex-col gap-4 border-t border-[#1b2a25] bg-[#0c1814] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">

      {/* Pagination information */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-xs text-[#c4b3a7]">

        <span>
          Showing{" "}
          <strong className="text-[#e0e7e2]">
            {firstItem}–{lastItem}
          </strong>{" "}
          of{" "}
          <strong className="text-[#e0e7e2]">
            {count.toLocaleString()}
          </strong>{" "}
          accounts
        </span>

        {/* Rows per page */}
        <label className="flex items-center gap-2">
          Rows per page:

          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="rounded-full bg-[#1b2a25] px-3 py-1.5 text-xs text-[#dce5df] outline-none"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

      </div>

      {/* Page navigation */}
      <nav
        className="flex items-center gap-1 self-end sm:self-auto"
        aria-label="User list pagination"
      >

        {/* Previous page */}
        <button
          type="button"
          onClick={() =>
            setPage((current) => Math.max(1, current - 1))
          }
          disabled={page === 1 || loading}
          className="flex items-center gap-1 rounded-full px-3 py-2 text-xs text-[#aebbb4] hover:bg-[#1b2a25] disabled:opacity-40"
        >
          <ChevronLeft size={14} />
          Prev
        </button>

        {/* Page numbers */}
        {pageNumbers.map((pageNumber, index) =>
          pageNumber === "..." ? (

            <span
              key={`ellipsis-${index}`}
              className="px-2 text-xs text-[#aebbb4]"
            >
              ...
            </span>

          ) : (

            <button
              key={pageNumber}
              type="button"
              onClick={() => setPage(pageNumber)}
              disabled={loading}
              className={`h-9 min-w-9 rounded-full px-3 text-xs transition ${
                page === pageNumber
                  ? "bg-[#ffb77f] font-semibold text-[#38271c]"
                  : "text-[#c6d0ca] hover:bg-[#1e3029]"
              }`}
            >
              {pageNumber.toLocaleString()}
            </button>

          )
        )}

        {/* Next page */}
        <button
          type="button"
          onClick={() =>
            setPage((current) =>
              Math.min(totalPages, current + 1)
            )
          }
          disabled={page >= totalPages || loading}
          className="flex items-center gap-1 rounded-full px-3 py-2 text-xs text-[#c6d0ca] hover:bg-[#1b2a25] disabled:opacity-40"
        >
          Next
          <ChevronRight size={14} />
        </button>

      </nav>
    </footer>
  );
}