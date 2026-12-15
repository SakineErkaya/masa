import type { ReactNode } from "react";
import { requireSession } from "@/entities/session/index.server";
import { DashboardShell } from "@/widgets/dashboard-shell";

// requireSession() is cached per request (React cache), so pages below can call it again for free
export async function DashboardLayout({ children }: { children: ReactNode }) {
  const session = await requireSession();
  return <DashboardShell session={session}>{children}</DashboardShell>;
}
