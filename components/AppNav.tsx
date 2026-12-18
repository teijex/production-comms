"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard, Radio, Building2, Users, History, Settings,
  ShieldCheck, LogOut, Menu, X,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/productions", label: "Productions", icon: Radio },
  { href: "/organizations", label: "Organizations", icon: Building2 },
  { href: "/team", label: "Team", icon: Users },
  { href: "/history", label: "History", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

export default function AppNav({
  name, email, avatarUrl, isSuperAdmin,
}: { name: string; email: string; avatarUrl: string | null; isSuperAdmin: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = isSuperAdmin
    ? [...LINKS, { href: "/admin", label: "Admin", icon: ShieldCheck }]
    : LINKS;

  const panel = (
    <div className="flex h-full flex-col">
      <div className="hidden pb-6 md:block"><Logo /></div>
      <nav className="flex-1 space-y-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
                active ? "bg-signal/15 text-signal" : "text-slate-300 hover:bg-white/5 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4" /> {label}
            </Link>
          );
        })}
      </nav>
      <div className="mt-4 border-t border-white/10 pt-4">
        <div className="mb-3 flex items-center gap-3">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="" className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-700 text-sm font-bold text-white">
              {(name || email).charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">{name}</p>
            <p className="truncate text-xs text-slate-500">{email}</p>
          </div>
        </div>
        <form action="/auth/signout" method="post">
          <button className="btn-secondary w-full"><LogOut className="h-4 w-4" /> Sign out</button>
        </form>
      </div>
    </div>
  );

  return (
    <>
      <header className="sticky top-0 z-40 flex items-center justify-between border-b border-white/10 bg-charcoal-900/95 px-4 py-3 backdrop-blur md:hidden">
        <Logo size={30} />
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg p-2 text-white hover:bg-white/10">
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-0 h-full w-72 bg-charcoal-900 p-4 shadow-2xl">
            <button onClick={() => setOpen(false)} aria-label="Close menu"
              className="mb-2 ml-auto block rounded-lg p-2 text-white hover:bg-white/10">
              <X className="h-5 w-5" />
            </button>
            {panel}
          </div>
        </div>
      )}

      <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-charcoal-900 p-4 md:sticky md:top-0 md:block md:h-screen">
        {panel}
      </aside>
    </>
  );
}
