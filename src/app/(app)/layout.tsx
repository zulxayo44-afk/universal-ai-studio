import Link from "next/link";
import { Coins, LogOut } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { getAccount } from "@/lib/account";
import { Logo } from "@/components/logo";
import { SideNav, MobileNav } from "@/components/nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  const acct = await getAccount(user.id);
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-panel/60 p-4 lg:flex">
        <div className="mb-6 px-2"><Logo href="/dashboard" /></div>
        <div className="flex-1 overflow-y-auto"><SideNav isAdmin={user.role === "admin"} /></div>
        <Link href="/billing" className="card mt-4 block p-3 hover:border-accent/50">
          <p className="text-[10px] uppercase tracking-widest text-muted">{acct.planName} plan</p>
          <p className="mt-1 flex items-center gap-1.5 text-lg font-bold text-white"><Coins className="h-4 w-4 text-amber-300" />{acct.available.toLocaleString()} <span className="text-xs font-normal text-muted">credits</span></p>
        </Link>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-line bg-bg/80 backdrop-blur">
          <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="lg:hidden"><Logo href="/dashboard" /></div>
            <div className="hidden text-sm text-muted lg:block">Signed in as <span className="text-white">{user.fullName ?? user.email}</span></div>
            <div className="flex items-center gap-2">
              <Link href="/billing" className="chip inline-flex items-center gap-1.5 text-white"><Coins className="h-3.5 w-3.5 text-amber-300" />{acct.available.toLocaleString()}</Link>
              <form action="/auth/signout" method="post">
                <button className="chip inline-flex items-center gap-1.5" aria-label="Sign out"><LogOut className="h-3.5 w-3.5" /><span className="hidden sm:inline">Sign out</span></button>
              </form>
            </div>
          </div>
          <MobileNav isAdmin={user.role === "admin"} />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
}
