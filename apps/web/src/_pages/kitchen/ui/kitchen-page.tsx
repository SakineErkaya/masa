import { kitchenTicketsSchema } from "@repo/shared/ordering";
import type { Metadata } from "next";
import { requireSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { KitchenScreen } from "./kitchen-screen";

export const metadata: Metadata = { title: "Mutfak" };

export async function KitchenPage() {
  const [session, initial] = await Promise.all([requireSession(), serverApiFetch("/kitchen/tickets", kitchenTicketsSchema)]);
  return <KitchenScreen initial={initial} role={session.role} restaurantName={session.restaurant.name} />;
}
