"use client";

import type { Role } from "@repo/shared/auth";
import { canTakePayments } from "@repo/shared/billing";
import { canManageDevices } from "@repo/shared/device";
import { ArmchairIcon, BanknoteIcon, BookOpenIcon, LayoutDashboardIcon, ReceiptTextIcon, TabletIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";

// canSee: pages a role can't use aren't offered (the page and the API refuse them anyway)
const allLinks: { href: string; label: string; icon: typeof LayoutDashboardIcon; canSee?: (role: Role) => boolean }[] = [
  { href: "/dashboard", label: "Panel", icon: LayoutDashboardIcon },
  { href: "/dashboard/orders", label: "Siparişler", icon: ReceiptTextIcon },
  { href: "/dashboard/floor", label: "Salon planı", icon: ArmchairIcon },
  { href: "/dashboard/billing", label: "Kasa", icon: BanknoteIcon, canSee: canTakePayments },
  { href: "/dashboard/menu", label: "Menü", icon: BookOpenIcon },
  { href: "/dashboard/devices", label: "Tabletler", icon: TabletIcon, canSee: canManageDevices },
];

// All rows have the same height, so the highlight slides by whole rows (--i) and nothing is measured.
// When the sidebar collapses the labels fade, but stay in the page as the links' accessible names.
export function DashboardNav({
  role,
  collapsed = false,
  onNavigate,
}: {
  role: Role;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const links = allLinks.filter((link) => link.canSee?.(role) ?? true);
  const activeIndex = links.findIndex((link) => link.href === pathname);
  return (
    <nav aria-label="Panel" style={{ "--i": activeIndex } as CSSProperties} className="relative grid">
      {activeIndex >= 0 && (
        <span
          aria-hidden
          className="absolute inset-x-0 top-0 h-11 translate-y-[calc(var(--i)*100%)] rounded-lg bg-primary motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
        />
      )}
      {links.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          onClick={onNavigate}
          title={collapsed ? label : undefined}
          aria-current={pathname === href ? "page" : undefined}
          className="relative flex h-11 items-center gap-3 overflow-hidden rounded-lg px-3.5 text-sm font-medium text-muted-foreground transition-colors duration-300 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-[current=page]:text-primary-foreground"
        >
          <Icon aria-hidden className="size-4.5 shrink-0" />
          <span className={`whitespace-nowrap transition-opacity duration-200 ${collapsed ? "opacity-0" : ""}`}>
            {label}
          </span>
        </Link>
      ))}
    </nav>
  );
}
