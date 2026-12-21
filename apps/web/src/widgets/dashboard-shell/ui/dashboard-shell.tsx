import type { ReactNode } from "react";
import type { Session } from "@/entities/session";
import { Header } from "./header";
import { Sidebar } from "./sidebar";

// Frame for every signed-in page: navigation on the left, restaurant and account on top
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
      <Sidebar defaultCollapsed={sidebarCollapsed} role={session.role} />
      <div className="min-w-0 flex-1">
        <Header session={session} />
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</div>
      </div>
    </div>
  );
}
