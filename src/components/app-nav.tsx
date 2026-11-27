"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, CalendarDays, ContactRound, House, UsersRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon };

const HOME: Item = { href: "/app", label: "Beranda", icon: House };
const EVENTS: Item = { href: "/app/event", label: "Event", icon: CalendarDays };
const CUSTOMERS: Item = { href: "/app/customer", label: "Customer", icon: ContactRound };
const PROPERTY: Item = { href: "/app/properti", label: "Properti", icon: Building2 };
const MEMBERS: Item = { href: "/app/anggota", label: "Anggota", icon: UsersRound };

const isActive = (path: string, href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

/** M3 navigation rail on wide screens, navigation bar on phones (five items at most). BEOs open from their event. */
export function AppNav({ showAdmin }: { showAdmin: boolean }) {
  const path = usePathname();
  const items = [HOME, EVENTS, CUSTOMERS, ...(showAdmin ? [PROPERTY, MEMBERS] : [])];

  return (
    <>
      <nav aria-label="Navigasi utama" className="sticky top-0 hidden h-dvh w-24 shrink-0 flex-col items-center gap-3 bg-surface-low py-5 md:flex">
        {items.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(path, item.href)} className="py-1" />
        ))}
      </nav>

      <nav
        aria-label="Navigasi utama"
        className="fixed inset-x-0 bottom-0 z-30 flex justify-around border-t border-outline-variant/60 bg-surface-low px-2 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
      >
        {items.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(path, item.href)} className="min-w-16" />
        ))}
      </nav>
    </>
  );
}

function NavLink({ item, active, className }: { item: Item; active: boolean; className: string }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} className={`press grid justify-items-center gap-1 text-xs font-bold ${className}`}>
      <span
        className={`grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 ${
          active ? "bg-secondary-container text-on-secondary-container" : "text-on-surface-variant"
        }`}
      >
        <Icon className="size-5" strokeWidth={active ? 2.4 : 2} aria-hidden />
      </span>
      <span className={active ? "text-on-surface" : "text-on-surface-variant"}>{item.label}</span>
    </Link>
  );
}
