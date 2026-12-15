import type { ReactNode } from "react";
import type { Session } from "@/entities/session";
import { MobileBar } from "./mobile-bar";
import { Sidebar } from "./sidebar";

// Frame for every signed-in page: who you are, where you are, how to leave
export function DashboardShell({
  session,
  sidebarCollapsed,
  children,
}: {
  session: Session;
  sidebarCollapsed: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-h-svh lg:flex">
      <MobileBar session={session} />
      <Sidebar session={session} defaultCollapsed={sidebarCollapsed} />
      <div className="min-w-0 flex-1">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</div>
      </div>
    </div>
  );
}
