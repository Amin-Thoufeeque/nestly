import { useState } from "react";
import { MoreVertical,ShieldAlert,ShieldCheck } from "lucide-react";
const AVATAR_COLORS = [
  "bg-[#31564f] text-[#c4e0d8]",
  "bg-[#303d39] text-[#d8c7a5]",
  "bg-[#b9a77e] text-[#28332e]",
  "bg-[#571f23] text-[#ffb2ac]",
];
function formatDate(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(date);
}
function UserAvatar({ name, index }) {
  return (
    <div
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
        AVATAR_COLORS[index % AVATAR_COLORS.length]
      }`}
    >
      {getInitials(name)}
    </div>
  );
}

function getInitials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function StatusBadge({ status }) {
  const styles = {
    ACTIVE: "bg-[#203b36] text-[#a9d0c5]",
    BLOCKED: "bg-[#482326] text-[#ffaaa5]",
    INACTIVE: "bg-[#35352d] text-[#d2c59f]",
  };

  const dots = {
    ACTIVE: "bg-[#a9d0c5]",
    BLOCKED: "bg-[#ffaaa5]",
    INACTIVE: "bg-[#d2c59f]",
  };

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold ${
        styles[status] || "bg-gray-700 text-gray-300"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          dots[status] || "bg-gray-400"
        }`}
      />

      {status || "UNKNOWN"}
    </span>
  );
}

function RoleBadge({ role }) {
  const isOwner = role === "OWNER";

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-semibold ${
        isOwner
          ? "bg-[#45382a] text-[#f4bd8c]"
          : "bg-[#203b36] text-[#a9d0c5]"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isOwner ? "bg-[#f4bd8c]" : "bg-[#a9d0c5]"
        }`}
      />

      {role}
    </span>
  );
}
function UserActions({
  user,
  openMenuId,
  setOpenMenuId,
  onViewUser,
  onToggleBlockUser,
}) {
  const isMenuOpen = openMenuId === user.id;
  const isBlocked = user.status === "BLOCKED";

  const handleBlock = () => {
    setOpenMenuId(null);
    onToggleBlockUser?.(user);
  };

  const handleView = () => {
    setOpenMenuId(null);
    onViewUser?.(user);
  };

  return (
    <div className="flex items-center justify-end gap-2">

      {/* View button */}
      <button
        type="button"
        onClick={handleView}
        className="rounded-full bg-[#202e29] px-4 py-2 text-xs font-medium transition hover:bg-[#2a3b34]"
      >
        View
      </button>

      {/* Block / Unblock button */}
      <button
        type="button"
        onClick={handleBlock}
        className={`rounded-full px-4 py-2 text-xs font-medium transition ${
          isBlocked
            ? "bg-[#24413a] text-[#b6d4c9] hover:bg-[#2e5147]"
            : "bg-[#202e29] text-[#f0a49a] hover:bg-[#3b2928]"
        }`}
      >
        {isBlocked ? "Unblock" : "Block"}
      </button>

      {/* More actions dropdown */}
      <div className="relative">

        <button
          type="button"
          onClick={() =>
            setOpenMenuId(isMenuOpen ? null : user.id)
          }
          aria-label={`More actions for ${user.name}`}
          aria-expanded={isMenuOpen}
          className="rounded-full p-2 text-[#d0bcae] hover:bg-[#2a3933]"
        >
          <MoreVertical size={17} />
        </button>

        {isMenuOpen && (
          <div className="absolute right-0 top-10 z-20 w-40 rounded-xl border border-[#34443d] bg-[#1a2923] p-1 shadow-xl">

            <button
              type="button"
              onClick={handleView}
              className="w-full rounded-lg px-3 py-2 text-left text-xs hover:bg-[#293a32]"
            >
              View details
            </button>

            <button
              type="button"
              onClick={handleBlock}
              className="w-full rounded-lg px-3 py-2 text-left text-xs text-[#e8aaa0] hover:bg-[#293a32]"
            >
              {isBlocked ? "Unblock account" : "Block account"}
            </button>

          </div>
        )}

      </div>
    </div>
  );
}
function LoadingRows() {
  return Array.from({ length: 6 }).map((_, index) => (
    <tr key={index} className="border-t border-[#20302c]">
      {Array.from({ length: 7 }).map((__, cellIndex) => (
        <td key={cellIndex} className="px-5 py-6">
          <div className="h-4 animate-pulse rounded bg-[#20302c]" />
        </td>
      ))}
    </tr>
  ));
}
function UserTableRow({
  user,
  index,
  openMenuId,
  setOpenMenuId,
  onViewUser,
  onToggleBlockUser,
}) {
  return (
    <tr className="h-[94px] border-t border-[#1b2a25] bg-[#13211d] transition-colors hover:bg-[#192a24] even:bg-[#172520]">

      {/* User information */}
      <td className="px-6">
        <div className="flex items-center gap-3">

          <UserAvatar name={user.name} index={index} />

          <div className="min-w-0">
            <div className="flex items-center gap-2">

              <p className="max-w-[125px] truncate text-sm font-medium">
                {user.name}
              </p>

              {/* Owner verification indicator */}
              {user.role === "OWNER" &&
                user.is_verified_owner === true && (
                  <ShieldCheck
                    size={15}
                    className="shrink-0 text-[#a9c9bc]"
                    title="Verified owner"
                  />
                )}

              {user.role === "OWNER" &&
                user.is_verified_owner === false && (
                  <ShieldAlert
                    size={15}
                    className="shrink-0 text-[#e5a58c]"
                    title="Owner not verified"
                  />
                )}

            </div>

            <p className="mt-1 text-[11px] text-[#a99a8f]">
              #USR-{String(user.id).padStart(4, "0")}
            </p>
          </div>

        </div>
      </td>

      {/* Email */}
      <td className="px-5">
        <span className="block max-w-[250px] truncate text-sm text-[#cdb9ac] underline decoration-[#75675f] underline-offset-4">
          {user.email}
        </span>
      </td>

      {/* Phone */}
      <td className="px-5 text-sm text-[#cdb9ac]">
        {user.phone}
      </td>

      {/* Account type */}
      <td className="px-5">
        <RoleBadge role={user.role} />
      </td>

      {/* Registration date */}
      <td className="px-5 text-sm text-[#cdb9ac]">
        {formatDate(user.created_at)}
      </td>

      {/* Account status */}
      <td className="px-5">
        <StatusBadge status={user.status} />
      </td>

      {/* User actions */}
      <td className="px-5">
        <UserActions
          user={user}
          openMenuId={openMenuId}
          setOpenMenuId={setOpenMenuId}
          onViewUser={onViewUser}
          onToggleBlockUser={onToggleBlockUser}
        />
      </td>

    </tr>
  );
}
export default function UsersTable({
  users,
  loading,
  error,
  onRetry,
  onViewUser,
  onToggleBlockUser,
}) {
  const [openMenuId, setOpenMenuId] = useState(null);

  return (
    <section className="overflow-hidden rounded-[18px] bg-[#0d1915]">

      {/* Error message */}
      {error && (
        <div className="m-4 flex items-center justify-between rounded-xl border border-[#713b3b] bg-[#351f20] px-4 py-3 text-sm text-[#ffb7b0]">

          <span>{error}</span>

          <button
            onClick={onRetry}
            className="font-semibold underline"
          >
            Retry
          </button>

        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto">

        <table className="w-full min-w-[1050px] border-collapse text-left">

          {/* Table header */}
          <thead className="bg-[#0b1713]">
            <tr className="h-[64px] text-[10px] font-bold tracking-widest text-[#cdb9ac]">

              <th className="w-[18%] px-6">USER / HOST</th>
              <th className="w-[23%] px-5">EMAIL</th>
              <th className="w-[10%] px-5">PHONE</th>
              <th className="w-[11%] px-5">ACCOUNT TYPE</th>
              <th className="w-[11%] px-5">REGISTERED</th>
              <th className="w-[11%] px-5">STATUS</th>
              <th className="w-[16%] px-5 text-right">ACTIONS</th>

            </tr>
          </thead>

          {/* Table body */}
          <tbody>

            {loading ? (
              <LoadingRows />
            ) : users.length > 0 ? (

              users.map((user, index) => (
                <UserTableRow
                  key={user.id}
                  user={user}
                  index={index}
                  openMenuId={openMenuId}
                  setOpenMenuId={setOpenMenuId}
                  onViewUser={onViewUser}
                  onToggleBlockUser={onToggleBlockUser}
                />
              ))

            ) : (

              <tr>
                <td
                  colSpan={7}
                  className="px-6 py-16 text-center text-sm text-[#a99a8f]"
                >
                  No users found. Try changing your search or filters.
                </td>
              </tr>

            )}

          </tbody>

        </table>
      </div>
    </section>
  );
}