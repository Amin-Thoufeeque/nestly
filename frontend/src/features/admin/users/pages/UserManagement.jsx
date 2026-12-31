import {
  useEffect,
  useMemo,
  useState,
} from "react";

import { useNavigate } from "react-router-dom";
import { useUser } from "../../../../app/provider/UserContext";

import UsersTable from "../components/UsersTable";
import UserPagination from "../components/UserPagination";
import UserFilters from "../components/UserFilters";

import {
  getAdminUsers,
  updateAdminUserStatus,
} from "../api/adminApi";

// ============================================================
// CONSTANTS
// ============================================================


const PAGE_SIZE_OPTIONS = [6, 10, 20, 50];

// ============================================================
// PAGINATION HELPER
// ============================================================

function getPageNumbers(page, totalPages) {
  if (totalPages <= 5) {
    return Array.from(
      { length: totalPages },
      (_, index) => index + 1
    );
  }

  if (page <= 3) {
    return [
      1,
      2,
      3,
      "...",
      totalPages,
    ];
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
// PAGE HEADER
// ============================================================


function CreateAdminButton({ handleCreate }) {
  return (
    <button
      className="inline-flex items-center gap-2 rounded-lg bg-nestly-amber px-5 py-2.5 text-sm font-medium text-black shadow-sm transition-all duration-200 hover:bg-nestly-amber/90 hover:shadow-md active:scale-[0.98]"
      onClick={handleCreate}
    >
      <span className="text-lg leading-none">+</span>
      Add Admin
    </button>
  );
}




function UserManagementHeader({ handleCreate, canCreateAdmin }) {
  return (
    <div className="mb-5 flex items-center justify-between gap-4 sm:mb-7">
      <div>
        {/* Heading */}
        <h1 className="text-2xl font-semibold tracking-tight text-[#dce6e1] sm:text-3xl md:text-[38px]">
          User & Owner Management
        </h1>

        {/* Description */}
        <p className="mt-2 max-w-[680px] text-xs leading-5 text-[#c1b2a7] sm:text-sm sm:leading-6 md:text-base">
          Directory of registered guests, property
          hosts, identity audit states, and platform
          access controls.
        </p>
      </div>


      {canCreateAdmin && <CreateAdminButton handleCreate={handleCreate} />}


    </div>
  );
}

// ============================================================
// MAIN PAGE
// ============================================================

export default function UserManagement({
  onViewUser,
}) {

  // ==========================================================
  // STATE
  // ==========================================================

  const [users, setUsers] = useState([]);

  const [searchInput, setSearchInput] =
    useState("");

  const [search, setSearch] =
    useState("");

  const [role, setRole] =
    useState("");

  const [status, setStatus] =
    useState("");

  const [page, setPage] =
    useState(1);

  const [pageSize, setPageSize] =
    useState(6);

  const [count, setCount] =
    useState(0);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  const [refreshKey, setRefreshKey] =
    useState(0);

  const navigate = useNavigate()
  const { isSuperAdmin } = useUser();
  // ==========================================================
  // DEBOUNCED SEARCH
  // ==========================================================

  useEffect(() => {
    const timeout = setTimeout(() => {
      const trimmedSearch = searchInput.trim();

      setSearch(trimmedSearch);
      setPage(1);
    }, 350);

    return () => clearTimeout(timeout);
  }, [searchInput]);

  // ==========================================================
  // FETCH USERS
  // ==========================================================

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

        if (!isCurrentRequest) {
          return;
        }

        setUsers(data.results || []);
        setCount(data.count || 0);

      } catch (err) {
        if (!isCurrentRequest) {
          return;
        }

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

  }, [
    page,
    pageSize,
    role,
    status,
    search,
    refreshKey,
  ]);

  // ==========================================================
  // BLOCK / UNBLOCK USER
  // ==========================================================

  const handleToggleBlockUser = async (user) => {
    const isBlocked = user.status === "BLOCKED";

    const action = isBlocked
      ? "UNBLOCK"
      : "BLOCK";

    try {
      // Call backend API
      const response = await updateAdminUserStatus(
        user.id,
        action
      );

      // Update local UI after successful API response
      setUsers((prevUsers) =>
        prevUsers.map((currentUser) =>
          currentUser.id === user.id
            ? {
              ...currentUser,
              status:
                action === "BLOCK"
                  ? "BLOCKED"
                  : "ACTIVE",
            }
            : currentUser
        )
      );

      // Success message in console
      console.log(response.message);

    } catch (err) {
      console.error(
        "Failed to update user status:",
        err
      );

      const errorMessage =
        err.response?.data?.detail ||
        err.response?.data?.message ||
        "Failed to update user status.";

      console.error(errorMessage);
    }
  };

  // ==========================================================
  // PAGINATION
  // ==========================================================

  const totalPages = Math.max(
    1,
    Math.ceil(count / pageSize)
  );

  // Automatically move to last valid page
  // when filtering reduces the number of pages.
  useEffect(() => {
    if (
      page > totalPages &&
      totalPages > 0
    ) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  const firstItem =
    count === 0
      ? 0
      : (page - 1) * pageSize + 1;

  const lastItem = Math.min(
    page * pageSize,
    count
  );

  const pageNumbers = useMemo(
    () =>
      getPageNumbers(
        page,
        totalPages
      ),
    [page, totalPages]
  );

  // ==========================================================
  // RETRY
  // ==========================================================

  const handleRetry = () => {
    setRefreshKey(
      (previous) => previous + 1
    );
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#091512] text-[#d8e2dd]">

      {/* ======================================================
          MAIN CONTENT
      ====================================================== */}

      <main className="mx-auto w-full max-w-[1440px] px-3 pb-8 pt-6 sm:px-5 sm:pb-12 sm:pt-8 md:px-8 lg:px-12">

        {/* Header */}
        <UserManagementHeader
          handleCreate={() => navigate("/admin/create-admin")}
          canCreateAdmin={isSuperAdmin}
        />

        {/* ==================================================
            FILTERS
        ================================================== */}

        <UserFilters
          searchInput={searchInput}
          setSearchInput={setSearchInput}
          role={role}
          setRole={setRole}
          status={status}
          setStatus={setStatus}
          setPage={setPage}
        />

        {/* ==================================================
            USERS TABLE
        ================================================== */}

        <UsersTable
          users={users}
          loading={loading}
          error={error}
          onRetry={handleRetry}
          onViewUser={onViewUser}
          onToggleBlockUser={handleToggleBlockUser}
        />

        {/* ==================================================
            PAGINATION
        ================================================== */}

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