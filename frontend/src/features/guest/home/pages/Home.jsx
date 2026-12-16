import { Link, useNavigate } from "react-router-dom";
import { useUser } from "../../../../app/provider/UserContext";

export default function HomePage() {
    const navigate = useNavigate();
    const { user, isAuthenticated, logout } = useUser();

    const handleLogout = () => {
        logout();
        navigate("/login", { replace: true });
    };

    return (
        <main className="min-h-screen bg-[#091512] px-6 py-12 text-[#d8e2dd]">
            <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#111e1a] p-8">
                <h1 className="font-grotesk text-2xl font-semibold text-white">
                    {user?.name ? `Welcome home, ${user.name}` : "Welcome home"}
                </h1>

                {isAuthenticated ? (
                    <div className="mt-4 space-y-4">
                        <p className="text-sm text-[#aab9b2]">
                            Signed in as <span className="font-medium text-white">{user.email}</span> ({user.role})
                        </p>

                        <button
                            type="button"
                            onClick={handleLogout}
                            className="rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-300 transition hover:bg-red-500/20"
                        >
                            Log Out
                        </button>
                    </div>
                ) : (
                    <div className="mt-4">
                        <Link
                            to="/login"
                            className="inline-block rounded-xl bg-nestly-primary px-4 py-2 text-sm font-semibold text-[#28180b]"
                        >
                            Sign In
                        </Link>
                    </div>
                )}
            </div>
        </main>
    );
}
