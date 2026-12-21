"use client";

import type { Role } from "@repo/shared/auth";
import { Button } from "@repo/ui/components/button";
import { PanelLeftCloseIcon, PanelLeftOpenIcon } from "lucide-react";
import { useState } from "react";
import { SIDEBAR_COOKIE } from "../model/sidebar-cookie";
import { DashboardNav } from "./dashboard-nav";

const ONE_YEAR = 60 * 60 * 24 * 365;

// Desktop navigation. The choice is kept in a cookie (not localStorage), because the server
// needs it too: the first HTML already has the right width and nothing jumps on load.
export function Sidebar({ defaultCollapsed, role }: { defaultCollapsed: boolean; role: Role }) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  function toggle() {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
  }

  const fade = `whitespace-nowrap transition-opacity duration-200 ${collapsed ? "opacity-0" : ""}`;

  return (
    <aside
      className={`sticky top-0 hidden h-svh shrink-0 flex-col gap-6 overflow-hidden border-r bg-sidebar px-3 pt-2.5 pb-4 ease-out motion-safe:transition-[width] motion-safe:duration-300 lg:flex ${collapsed ? "w-17" : "w-60"}`}
    >
      <div className="relative h-9">
        <p
          className={`absolute inset-y-0 right-10 left-3.5 truncate text-lg leading-9 font-semibold tracking-tight ${fade}`}
          aria-hidden={collapsed}
        >
          Masa
        </p>
        <Button
          variant="ghost"
          size="icon-lg"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Yan menüyü genişlet" : "Yan menüyü daralt"}
          onClick={toggle}
          className="absolute top-0 right-0.5"
        >
          {collapsed ? <PanelLeftOpenIcon /> : <PanelLeftCloseIcon />}
        </Button>
      </div>

      <DashboardNav role={role} collapsed={collapsed} />
    </aside>
  );
}
