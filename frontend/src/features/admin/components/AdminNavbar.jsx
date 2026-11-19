import {UserRound} from "lucide-react"
export function AdminNavbar() {
  return (
    <header className="flex h-[82px] items-center justify-between border-b border-[#1b2a26] bg-[#101d19] px-6 sm:px-10 lg:px-[11%]">

      {/* Brand */}
      <div className="flex items-center gap-3">
        <span className="text-[22px] font-semibold tracking-tight">
          Nestly
        </span>

        <span className="rounded-full border border-[#46645b] bg-[#29443d] px-3 py-1 text-[10px] font-bold tracking-widest text-[#b9d0c8]">
          ADMIN
        </span>
      </div>

      {/* Admin profile */}
      <div className="flex items-center gap-3">

        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#ffbd83] text-[#4c3020]">
          <UserRound size={19} />
        </div>

        <div className="hidden sm:block">
          <p className="text-sm font-medium">
            Nordic Ops
          </p>

          <p className="text-[10px] font-bold tracking-widest text-[#d5b7a2]">
            SUPERADMIN
          </p>
        </div>

      </div>
    </header>
  );
}