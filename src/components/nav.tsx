"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import {
  LayoutDashboard, ImageIcon, Clapperboard, Mic, Film, Users, History, CreditCard, Settings, Shield, UserCircle, KeyRound,
} from "lucide-react";

const MAIN = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/studio/image", label: "Image Studio", icon: ImageIcon },
  { href: "/studio/video", label: "Video Studio", icon: Clapperboard },
  { href: "/studio/voice", label: "Voice Studio", icon: Mic },
  { href: "/studio/cartoon", label: "Cartoon Studio", icon: Film },
  { href: "/characters", label: "Characters", icon: Users },
  { href: "/history", label: "History & Library", icon: History },
];
const ACCOUNT = [
  { href: "/billing", label: "Credits & Plan", icon: CreditCard },
  { href: "/profile", label: "Profile", icon: UserCircle },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/setup", label: "API Setup", icon: KeyRound },
];

function Item({ href, label, icon: Icon }: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }) {
  const path = usePathname();
  const active = path === href || (href !== "/dashboard" && path.startsWith(href + "/")) || path === href;
  return (
    <Link
      href={href}
      className={clsx(
        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
        active ? "bg-gradient-to-r from-accent/25 to-accent-2/10 text-white" : "text-muted hover:bg-panel-2 hover:text-white",
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="whitespace-nowrap">{label}</span>
    </Link>
  );
}

export function SideNav({ isAdmin }: { isAdmin: boolean }) {
  return (
    <nav className="flex flex-col gap-1">
      {MAIN.map((i) => <Item key={i.href} {...i} />)}
      <p className="mt-4 px-3 text-[10px] font-semibold uppercase tracking-widest text-muted/70">Account</p>
      {ACCOUNT.map((i) => <Item key={i.href} {...i} />)}
      {isAdmin && (
        <>
          <p className="mt-4 px-3 text-[10px] font-semibold uppercase tracking-widest text-muted/70">Admin</p>
          <Item href="/admin" label="Admin Panel" icon={Shield} />
        </>
      )}
    </nav>
  );
}

export function MobileNav({ isAdmin }: { isAdmin: boolean }) {
  const items = [...MAIN, ...ACCOUNT, ...(isAdmin ? [{ href: "/admin", label: "Admin", icon: Shield }] : [])];
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden">
      {items.map((i) => <Item key={i.href} {...i} />)}
    </nav>
  );
}
