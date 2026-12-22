import type { ReactNode } from "react";
import type { Session } from "@/entities/session";
import { WaiterCallStrip, WaiterCallsProvider } from "@/features/waiter-calls";
import { Header } from "./header";
import { Sidebar } from "./sidebar";

// Frame for every signed-in page: navigation on the left, restaurant and account on top.
// Printing (QR codes) shows the page alone: the frame is hidden and the margins are the paper's.
// Waiter calls ride along on every page, under the header.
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
    <WaiterCallsProvider role={session.role}>
      <div className="min-h-svh lg:flex">
        <div className="contents print:hidden">
          <Sidebar defaultCollapsed={sidebarCollapsed} role={session.role} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="contents print:hidden">
            <Header session={session} />
            <WaiterCallStrip />
          </div>
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8 print:max-w-none print:p-0">{children}</div>
        </div>
      </div>
    </WaiterCallsProvider>
  );
}
