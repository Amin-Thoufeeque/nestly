export default function AdminRegisterHeader() {
    return (
        <header className="flex h-20 items-center justify-between border-b border-white/5 bg-nestly-surface/80 px-6 backdrop-blur-xl lg:px-12">
            <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-nestly-primary/15 text-nestly-primary">
                    <span className="text-xl">⌂</span>
                </div>

                <div>
                    <h1 className="font-grotesk text-lg font-semibold tracking-wide">
                        NESTLY
                    </h1>
                    <p className="text-[9px] tracking-[0.2em] text-nestly-muted">
                        SANCTUARY & WILD
                    </p>
                </div>
            </div>

            <span className="hidden text-xs text-nestly-muted sm:block">
                Administration · Secure access
            </span>
        </header>
    );
}