import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { requireSession } from "@/entities/session/index.server";
import { DashboardShell, SIDEBAR_COOKIE } from "@/widgets/dashboard-shell";

// requireSession() is cached per request (React cache), so pages below can call it again for free
export async function DashboardLayout({ children }: { children: ReactNode }) {
  const [session, cookieStore] = await Promise.all([requireSession(), cookies()]);
  return (
    <DashboardShell session={session} sidebarCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed"}>
      {children}
    </DashboardShell>
  );
}
