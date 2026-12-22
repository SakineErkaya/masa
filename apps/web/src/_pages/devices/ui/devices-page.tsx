import { canManageDevices, devicesSchema } from "@repo/shared/device";
import type { Metadata } from "next";
import { requireSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { DevicesWorkspace } from "./devices-workspace";

export const metadata: Metadata = { title: "Tabletler" };

export async function DevicesPage() {
  const session = await requireSession();
  if (!canManageDevices(session.role)) {
    return (
      <main className="grid gap-6">
        <h1 className="text-2xl font-semibold tracking-tight">Tabletler</h1>
        <p>Tabletleri yalnızca restoran sahibi ve müdür bağlayabilir.</p>
      </main>
    );
  }
  const { devices } = await serverApiFetch("/devices", devicesSchema);
  return (
    <main className="grid gap-6">
      <DevicesWorkspace initial={devices} />
    </main>
  );
}
