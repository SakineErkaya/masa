import { billsSchema } from "@repo/shared/billing";
import { floorSchema } from "@repo/shared/floor";
import { staffOrdersSchema } from "@repo/shared/ordering";
import { apiFetch } from "@/shared/api";

const fresh: RequestInit = { cache: "no-store" };

// The live plan is put together from three answers the API already gives: where the tables
// stand, who is seated and waiting, and (for roles that see money) what each table owes
export const floorApi = {
  floor: () => apiFetch("/floor", floorSchema, fresh),
  orders: () => apiFetch("/orders", staffOrdersSchema, fresh),
  bills: () => apiFetch("/bills", billsSchema, fresh),
};
