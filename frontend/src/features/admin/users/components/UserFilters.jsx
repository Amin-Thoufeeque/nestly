import {
  Search,
  ChevronDown,
  ArrowUpDown,
} from "lucide-react";
export default function UserFilters({
  searchInput,
  setSearchInput,
  role,
  setRole,
  status,
  setStatus,
  setPage,
}) {
  return (
    <section className="mb-6 flex flex-col gap-2 rounded-[18px] bg-[#14221e] p-2 md:flex-row">

      {/* Search input */}
      <label className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 rounded-full bg-[#192823] px-4">

        <Search size={19} className="shrink-0 text-[#d8c2b3]" />

        <input
          type="search"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by name, email, or phone..."
          className="min-w-0 flex-1 bg-transparent text-sm text-[#e0e8e3] outline-none placeholder:text-[#75827c]"
        />

        <kbd className="hidden rounded-md bg-[#293832] px-2 py-1 text-[10px] text-[#c4c9c5] sm:inline">
          ⌘K
        </kbd>

      </label>

      {/* Role filter */}
      <div className="relative">
        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          className="h-[48px] w-full appearance-none rounded-full bg-[#192823] px-4 pr-10 text-sm text-[#cbd5cf] outline-none md:w-[180px]"
        >
          <option value="">Type: All Types</option>
          <option value="OWNER">Owner</option>
          <option value="GUEST">Guest</option>
        </select>

        <ChevronDown
          size={16}
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
        />
      </div>

      {/* Status filter */}
      <div className="relative">
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-[48px] w-full appearance-none rounded-full bg-[#192823] px-4 pr-10 text-sm text-[#cbd5cf] outline-none md:w-[180px]"
        >
          <option value="">Status: All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="BLOCKED">Blocked</option>
          <option value="INACTIVE">Inactive</option>
        </select>

        <ChevronDown
          size={16}
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
        />
      </div>

      {/* Sorting */}
      <div className="relative">
        <select
          defaultValue="newest"
          disabled
          className="h-[48px] w-full appearance-none rounded-full bg-[#192823] px-4 pr-10 text-sm text-[#cbd5cf] outline-none md:w-[220px]"
        >
          <option value="newest">
            Sort: Registration (Newest)
          </option>
        </select>

        <ArrowUpDown
          size={16}
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2"
        />
      </div>

    </section>
  );
}