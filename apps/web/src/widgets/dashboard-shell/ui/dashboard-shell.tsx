import type { ReactNode } from "react";
import { roleLabel, type Session } from "@/entities/session";
import { LogoutButton } from "@/features/auth";
import { NavLink } from "./nav-link";

// Frame for every signed-in page: who you are, where you are, how to leave
export function DashboardShell({ session, children }: { session: Session; children: ReactNode }) {
  return (
    <div className="min-h-svh">
      <header className="border-b">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <p className="font-semibold tracking-tight">{session.restaurant.name}</p>
          <nav aria-label="Panel" className="flex gap-1">
            <NavLink href="/dashboard">Panel</NavLink>
            <NavLink href="/dashboard/menu">Menü</NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-4">
            <p className="text-right text-sm leading-tight">
              {session.user.name}
              <span className="block text-xs text-muted-foreground">{roleLabel[session.role]}</span>
            </p>
            <LogoutButton />
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-4xl px-6 py-8">{children}</div>
    </div>
  );
}
