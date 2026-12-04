export default function AdminRegisterIntro() {
    return (
        <div className="max-w-lg">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-nestly-primary/20 bg-nestly-primary/10 px-4 py-2 text-xs font-medium text-nestly-amber">
                <span className="h-1.5 w-1.5 rounded-full bg-nestly-primary" />
                NESTLY ADMINISTRATION
            </div>

            <h2 className="font-grotesk text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                Create a new
                <span className="block text-nestly-primary">
                    administrator.
                </span>
            </h2>

            <p className="mt-6 max-w-md text-sm leading-7 text-nestly-muted sm:text-base">
                Expand your trusted team and empower them to manage
                properties, users, and the Nestly experience.
            </p>

            <div className="mt-10 rounded-2xl border border-white/5 bg-nestly-surface p-5">
                <div className="flex items-start gap-4">
                    <div className="rounded-xl bg-nestly-green p-3 text-nestly-amber">
                        ✦
                    </div>

                    <div>
                        <h3 className="font-medium">Built on trust</h3>
                        <p className="mt-1 text-xs leading-6 text-nestly-muted">
                            Administrator accounts require email verification
                            before they can access the platform.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}