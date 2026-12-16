import { tablesSchema } from "@repo/shared/floor";
import { staffOrdersSchema } from "@repo/shared/ordering";
import type { Metadata } from "next";
import { requireSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { OrdersWorkspace } from "./orders-workspace";

export const metadata: Metadata = { title: "Siparişler" };

export async function OrdersPage() {
  const [session, orders, { tables }] = await Promise.all([
    requireSession(),
    serverApiFetch("/orders", staffOrdersSchema),
    serverApiFetch("/tables", tablesSchema),
  ]);
  return <OrdersWorkspace initial={orders} tables={tables} role={session.role} />;
}
