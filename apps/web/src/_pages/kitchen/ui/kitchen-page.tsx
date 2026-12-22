import { kitchenTicketsSchema } from "@repo/shared/ordering";
import type { Metadata } from "next";
import { requireKitchenSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { KitchenScreen } from "./kitchen-screen";

export const metadata: Metadata = { title: "Mutfak" };

// A signed-in person or a paired tablet. The session first: without one, the tickets call would
// fail before the redirect to pairing could happen.
export async function KitchenPage() {
  const access = await requireKitchenSession();
  const initial = await serverApiFetch("/kitchen/tickets", kitchenTicketsSchema);
  return (
    <KitchenScreen
      initial={initial}
      role={access.session.role}
      restaurantName={access.session.restaurant.name}
      device={access.kind === "device" ? access.session.device : null}
    />
  );
}
