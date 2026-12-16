import { Link } from "react-router-dom";
import { useUser } from "../../../../app/provider/UserContext";

export default function HomePage() {
    const { user, isAuthenticated } = useUser();

    return (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
            <div className="rounded-3xl border border-white/10 bg-[#111e1a] p-8">
                <h1 className="font-grotesk text-2xl font-semibold text-white">
                    {user?.name ? `Welcome home, ${user.name}` : "Welcome home"}
                </h1>

                {isAuthenticated ? (
                    <p className="mt-3 text-sm text-[#aab9b2]">
                        Signed in as <span className="font-medium text-white">{user.email}</span> ({user.role})
                    </p>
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
        </section>
    );
}
