
import { Suspense, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useUser } from "../../app/provider/UserContext";

export default function OwnerLayout() {
    const [menuOpen, setMenuOpen] = useState(false);
    const { user } = useUser();

    const navItems = [
        { name: "Overview", path: "/owner/overview" },
        { name: "Properties", path: "/owner/my-properties" },
        { name: "Bookings", path: "/owner/bookings" },
        { name: "Earnings", path: "/owner/earnings" },
    ];

    const navLinkClass = ({ isActive }) =>
        `rounded-full px-5 py-2 text-sm transition-all duration-200 ${isActive
            ? "bg-[#1c2925] text-[#ffa66e]"
            : "text-[#c5d0cb] hover:bg-[#16221e] hover:text-white"
        }`;

    return (
        <div className="min-h-screen bg-[#091512] text-[#d8e2dd]">
            {/* Navbar */}
            <nav className="relative z-50 border-b border-white/5 bg-[#091512]">
                <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-4 sm:px-6">

                    {/* Brand */}
                    <div className="flex shrink-0 items-center gap-3">
                        <span className="text-xl font-semibold tracking-tight sm:text-2xl">
                            Nestly
                        </span>

                        <span className="rounded-full bg-[#1c2925] px-3 py-1 text-xs font-semibold text-[#ffa66e]">
                            HOST
                        </span>
                    </div>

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

                    {/* Desktop profile */}
                    <NavLink
                        to="/owner/profile"
                        aria-label="Profile"
                        title={user?.name || "Profile"}
                        className="hidden h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-[#ffb77d] text-[#432719] transition hover:bg-[#ffc493] md:flex"
                    >
                        {user?.profile_picture_url ? (
                            <img
                                src={user.profile_picture_url}
                                alt={user.name || "Owner profile"}
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            <ProfileIcon />
                        )}
                    </NavLink>

                    {/* Mobile menu button */}
                    <button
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

                            {/* Mobile profile */}
                            <NavLink
                                to="/owner/profile"
                                onClick={() => setMenuOpen(false)}
                                className="mt-2 flex items-center gap-3 rounded-xl bg-[#1c2925] px-4 py-3 text-sm text-[#c5d0cb] hover:bg-[#243832]"
                            >
                                <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#ffb77d] text-[#432719]">
                                    {user?.profile_picture_url ? (
                                        <img
                                            src={user.profile_picture_url}
                                            alt={user.name || "Owner profile"}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <ProfileIcon />
                                    )}
                                </div>
                                {user?.name || "Profile"}
                            </NavLink>
                        </div>
                    </div>
                )}
            </nav>

            {/* Page content */}
            <main>
                <Suspense
                    fallback={
                        <div className="flex min-h-[60vh] items-center justify-center text-sm text-[#c5d0cb]">
                            Loading page...
                        </div>
                    }
                >
                    <Outlet />
                </Suspense>
            </main>
        </div>
    );
}

/* Icons */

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

function ProfileIcon() {
    return (
        <svg
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5 20c0-4 3-6 7-6s7 2 7 6" />
        </svg>
    );
}
