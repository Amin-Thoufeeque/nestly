
import { useEffect, useMemo, useState } from "react";

import { AdminNavbar } from "../../components/AdminNavbar";
import UsersTable from "../components/UsersTable";
import { getAdminUsers } from "../api/adminApi";
import UserPagination from "../components/UserPagination";
import UserFilters from "../components/UserFilters";
// ============================================================
// CONSTANTS
// ============================================================

const PAGE_SIZE_OPTIONS = [6, 10, 20, 50];


// Generate pagination numbers
function getPageNumbers(page, totalPages) {
  if (totalPages <= 5) {
    return Array.from(
      { length: totalPages },
      (_, index) => index + 1
    );
  }

  if (page <= 3) {
    return [1, 2, 3, "...", totalPages];
  }

  if (page >= totalPages - 2) {
    return [
      1,
      "...",
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }

  return [
    1,
    "...",
    page,
    page + 1,
    "...",
    totalPages,
  ];
}

// ============================================================
// COMPONENT 2: PAGE HEADER
// ============================================================

function UserManagementHeader() {
  return (
    <div className="mb-7">

      {/* Breadcrumb */}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-[10px] font-bold tracking-widest text-[#c9b4a6]">
        <span>SANCTUARY CENTRAL COMMAND</span>
        <span>/</span>
        <span>DIRECTORY</span>
        <span>/</span>
        <span className="text-[#ffb77f]">
          USER & OWNER MANAGEMENT
        </span>
      </div>

      <h1 className="text-3xl font-semibold tracking-tight text-[#dce6e1] sm:text-[38px]">
        User & Owner Management
      </h1>

      <p className="mt-1 max-w-[680px] text-sm leading-6 text-[#c1b2a7] sm:text-base">
        Directory of registered guests, property hosts, identity audit
        states, and platform access controls across Scandinavian sanctuaries.
      </p>

    </div>
  );
}


export default function UserManagement({
  onViewUser,
  onToggleBlockUser,
}) {
  // ----------------------------------------------------------
  // STATE MANAGEMENT
  // ----------------------------------------------------------

  const [users, setUsers] = useState([]);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);

  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [refreshKey, setRefreshKey] = useState(0);

  // ----------------------------------------------------------
  // DEBOUNCED SEARCH
  // Wait 350ms after typing before searching
  // ----------------------------------------------------------

  useEffect(() => {
    const timeout = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);

    return () => clearTimeout(timeout);
  }, [searchInput]);

  // ----------------------------------------------------------
  // FETCH USERS FROM DJANGO API
  // Runs when search, filters or pagination changes
  // ----------------------------------------------------------

  useEffect(() => {
    let isCurrentRequest = true;

    async function fetchUsers() {
      setLoading(true);
      setError("");

      try {
        const data = await getAdminUsers({
          page,
          pageSize,
          role: role || undefined,
          status: status || undefined,
          search: search || undefined,
        });

        // Ignore outdated requests
        if (!isCurrentRequest) return;

        setUsers(data.results || []);
        setCount(data.count || 0);

      } catch (err) {
        if (!isCurrentRequest) return;

        setError(
          err.response?.data?.detail ||
          err.response?.data?.message ||
          "Unable to load users. Please try again."
        );

      } finally {
        if (isCurrentRequest) {
          setLoading(false);
        }
      }
    }

    fetchUsers();

    return () => {
      isCurrentRequest = false;
    };

  }, [page, pageSize, role, status, search, refreshKey]);

  // ----------------------------------------------------------
  // PAGINATION CALCULATIONS
  // ----------------------------------------------------------

  const totalPages = Math.max(
    1,
    Math.ceil(count / pageSize)
  );

  const firstItem =
    count === 0 ? 0 : (page - 1) * pageSize + 1;

  const lastItem = Math.min(page * pageSize, count);

  const pageNumbers = useMemo(
    () => getPageNumbers(page, totalPages),
    [page, totalPages]
  );

  // ----------------------------------------------------------
  // EVENT HANDLERS
  // ----------------------------------------------------------

  // Retry API request
  const handleRetry = () => {
    setRefreshKey((prev) => prev + 1);
  };

  // ----------------------------------------------------------
  // PAGE UI
  // ----------------------------------------------------------

  return (
    <div className="min-h-screen bg-[#091512] text-[#d8e2dd]">

      {/* Admin navigation */}
      <AdminNavbar />

      <main className="mx-auto w-full max-w-[1440px] px-5 pb-12 pt-10 sm:px-8 lg:px-12">

        {/* Page heading */}
        <UserManagementHeader />

        {/* Search and filters */}
        <UserFilters
          searchInput={searchInput}
          setSearchInput={setSearchInput}
          role={role}
          setRole={setRole}
          status={status}
          setStatus={setStatus}
          setPage={setPage}
        />

        {/* Users table */}
        <UsersTable
          users={users}
          loading={loading}
          error={error}
          onRetry={handleRetry}
          onViewUser={onViewUser}
          onToggleBlockUser={onToggleBlockUser}
        />

        {/* Pagination */}
        <UserPagination
          count={count}
          firstItem={firstItem}
          lastItem={lastItem}
          page={page}
          pageSize={pageSize}
          setPageSize={setPageSize}
          pageSizeOptions={PAGE_SIZE_OPTIONS}
          totalPages={totalPages}
          pageNumbers={pageNumbers}
          loading={loading}
          setPage={setPage}
        />

      </main>
    </div>
  );
}
