import { billsSchema } from "@repo/shared/billing";
import {
  floorAreaSchema,
  floorSchema,
  floorTableSchema,
  type CreateTableInput,
  type Placement,
  type UpdateTableInput,
} from "@repo/shared/floor";
import { staffOrdersSchema } from "@repo/shared/ordering";
import { z } from "zod";
import { apiFetch, jsonBody } from "@/shared/api";

const fresh: RequestInit = { cache: "no-store" };
const patch = (body: unknown): RequestInit => ({ ...jsonBody(body), method: "PATCH" });
const put = (body: unknown): RequestInit => ({ ...jsonBody(body), method: "PUT" });
const remove: RequestInit = { method: "DELETE" };
const post: RequestInit = { method: "POST" };

// The live plan is put together from three answers the API already gives: where the tables
// stand, who is seated and waiting, and (for roles that see money) what each table owes.
// The rest changes the plan; only owners and managers may (the API checks).
export const floorApi = {
  floor: () => apiFetch("/floor", floorSchema, fresh),
  orders: () => apiFetch("/orders", staffOrdersSchema, fresh),
  bills: () => apiFetch("/bills", billsSchema, fresh),

  // One area's whole plan; the answer is the whole floor as saved
  saveLayout: (areaId: string, tables: Placement[]) => apiFetch(`/floor/areas/${areaId}/layout`, floorSchema, put({ tables })),
  createTable: (input: CreateTableInput) => apiFetch("/floor/tables", floorTableSchema, jsonBody(input)),
  updateTable: (id: string, input: UpdateTableInput) => apiFetch(`/floor/tables/${id}`, floorTableSchema, patch(input)),
  archiveTable: (id: string) => apiFetch(`/floor/tables/${id}`, z.undefined(), remove),
  replaceCode: (id: string) => apiFetch(`/floor/tables/${id}/code`, z.object({ code: z.string() }), post),
  createArea: (name: string) => apiFetch("/floor/areas", floorAreaSchema, jsonBody({ name })),
  renameArea: (id: string, name: string) => apiFetch(`/floor/areas/${id}`, floorAreaSchema, patch({ name })),
  archiveArea: (id: string) => apiFetch(`/floor/areas/${id}`, z.undefined(), remove),
};
