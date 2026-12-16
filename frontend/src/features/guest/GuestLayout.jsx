import { Suspense, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { LogOut, UserRound } from "lucide-react";
import { useUser } from "../../app/provider/UserContext";
import ConfirmationModal from "../shared/components/ConfirmationModal";

function OutletLoader() {
    return (
        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#c5d0cb]">
            Loading page...
        </div>
    );
}

export default function GuestLayout() {
    const navigate = useNavigate();
    const { user, isAuthenticated, logout } = useUser();
    const [menuOpen, setMenuOpen] = useState(false);
    const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);

    const navItems = [
        { name: "Home", path: "/home" },
    ];

    const navLinkClass = ({ isActive }) =>
        `rounded-full px-5 py-2 text-sm transition-all duration-200 ${isActive
            ? "bg-[#1c2925] text-[#ffa66e]"
            : "text-[#c5d0cb] hover:bg-[#16221e] hover:text-white"
        }`;

    const handleLogout = () => {
        setLogoutConfirmOpen(false);
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <div className="min-h-screen bg-[#091512] text-[#d8e2dd]">
            {/* Navbar */}
            <nav className="relative z-50 border-b border-white/5 bg-[#091512]">
                <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6">
                    {/* Brand */}
                    <Link to="/home" className="flex shrink-0 items-center gap-3">
                        <span className="text-xl font-semibold tracking-tight sm:text-2xl">
                            Nestly
                        </span>

                        {isAuthenticated && (
                            <span className="rounded-full bg-[#1c2925] px-3 py-1 text-xs font-semibold text-[#ffa66e]">
                                {user?.role || "GUEST"}
                            </span>
                        )}
                    </Link>

                    {/* Desktop navigation */}
                    <div className="hidden items-center gap-2 md:flex">
                        {navItems.map((item) => (
                            <NavLink
                                key={item.path}
                                to={item.path}
                                className={navLinkClass}
                            >
                                {item.name}
                            </NavLink>
                        ))}
                    </div>

                    {/* Desktop user section */}
                    <div className="hidden items-center gap-3 md:flex">
                        {isAuthenticated ? (
                            <>
                                <div className="flex items-center gap-3 rounded-xl p-2">
                                    <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-[#ffb77d] text-[#432719]">
                                        {user?.profile_picture_url ? (
                                            <img
                                                src={user.profile_picture_url}
                                                alt={user.name || "User profile"}
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <UserRound size={18} />
                                        )}
                                    </div>

                                    <div>
                                        <p className="text-sm font-medium text-white">
                                            {user?.name || "Guest"}
                                        </p>
                                        <p className="text-[11px] text-[#c5d0cb]">
                                            {user?.email}
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setLogoutConfirmOpen(true)}
                                    className="inline-flex items-center gap-2 rounded-xl border border-red-400/20 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 transition hover:bg-red-500/20"
                                >
                                    <LogOut size={14} />
                                    Log Out
                                </button>
                            </>
                        ) : (
                            <div className="flex items-center gap-2">
                                <Link
                                    to="/login"
                                    className="rounded-full px-4 py-2 text-sm text-[#c5d0cb] transition hover:bg-[#16221e] hover:text-white"
                                >
                                    Sign In
                                </Link>
                                <Link
                                    to="/register"
                                    className="rounded-full bg-[#ffb77d] px-4 py-2 text-sm font-semibold text-[#28180b] transition hover:bg-[#ffc493]"
                                >
                                    Register
                                </Link>
                            </div>
                        )}
                    </div>

                    {/* Mobile menu button */}
                    <button
                        type="button"
                        onClick={() => setMenuOpen((prev) => !prev)}
                        aria-label={menuOpen ? "Close menu" : "Open menu"}
                        aria-expanded={menuOpen}
                        className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1c2925] text-[#d8e2dd] transition hover:bg-[#243832] md:hidden"
                    >
                        {menuOpen ? <CloseIcon /> : <MenuIcon />}
                    </button>
                </div>

                {/* Mobile dropdown */}
                {menuOpen && (
                    <div className="absolute left-0 right-0 top-full border-b border-[#263832] bg-[#091512] p-4 shadow-xl md:hidden">
                        <div className="flex flex-col gap-2">
                            {navItems.map((item) => (
                                <NavLink
                                    key={item.path}
                                    to={item.path}
                                    onClick={() => setMenuOpen(false)}
                                    className={({ isActive }) =>
                                        `rounded-xl px-4 py-3 text-sm transition ${isActive
                                            ? "bg-[#1c2925] text-[#ffa66e]"
                                            : "text-[#c5d0cb] hover:bg-[#16221e]"
                                        }`
                                    }
                                >
                                    {item.name}
                                </NavLink>
                            ))}

                            {isAuthenticated ? (
                                <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-[#1c2925] p-3">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#ffb77d] text-[#432719]">
                                            {user?.profile_picture_url ? (
                                                <img
                                                    src={user.profile_picture_url}
                                                    alt={user.name || "User profile"}
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <UserRound size={18} />
                                            )}
                                        </div>

                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-medium text-white">
                                                {user?.name || "Guest"}
                                            </p>
                                            <p className="truncate text-xs text-[#c5d0cb]">
                                                {user?.email}
                                            </p>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMenuOpen(false);
                                            setLogoutConfirmOpen(true);
                                        }}
                                        className="shrink-0 rounded-lg border border-red-400/20 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300"
                                    >
                                        Log Out
                                    </button>
                                </div>
                            ) : (
                                <div className="mt-2 flex gap-2">
                                    <Link
                                        to="/login"
                                        onClick={() => setMenuOpen(false)}
                                        className="flex-1 rounded-xl border border-white/10 px-4 py-2.5 text-center text-sm text-[#c5d0cb]"
                                    >
                                        Sign In
                                    </Link>
                                    <Link
                                        to="/register"
                                        onClick={() => setMenuOpen(false)}
                                        className="flex-1 rounded-xl bg-[#ffb77d] px-4 py-2.5 text-center text-sm font-semibold text-[#28180b]"
                                    >
                                        Register
                                    </Link>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </nav>

            {/* Page content */}
            <main>
                <Suspense fallback={<OutletLoader />}>
                    <Outlet />
                </Suspense>
            </main>

            <ConfirmationModal
                open={logoutConfirmOpen}
                icon={LogOut}
                title="Log Out?"
                description="Are you sure you want to end your current session on this device?"
                confirmLabel="Log Out"
                variant="danger"
                onConfirm={handleLogout}
                onClose={() => setLogoutConfirmOpen(false)}
            />
        </div>
    );
}

function MenuIcon() {
    return (
        <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
        >
            <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
    );
}

function CloseIcon() {
    return (
        <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
        >
            <path d="m6 6 12 12M18 6 6 18" />
        </svg>
    );
}
