import {
  categorySchema,
  menuItemSchema,
  type CreateCategoryInput,
  type CreateMenuItemInput,
  type UpdateCategoryInput,
  type UpdateMenuItemInput,
} from "@repo/shared/menu";
import { z } from "zod";
import { apiFetch, jsonBody } from "@/shared/api";

// Every write the menu editor makes. Responses are validated with the shared schemas,
// so a contract drift between API and web fails loudly here instead of rendering garbage.
const patch = (body: unknown): RequestInit => ({ ...jsonBody(body), method: "PATCH" });
const remove: RequestInit = { method: "DELETE" };
// No content-type header: the browser adds it together with the multipart boundary
function putFile(field: string, file: File): RequestInit {
  const body = new FormData();
  body.append(field, file);
  return { method: "PUT", body };
}

export const menuApi = {
  createCategory: (input: CreateCategoryInput) => apiFetch("/menu/categories", categorySchema, jsonBody(input)),
  updateCategory: (id: string, input: UpdateCategoryInput) =>
    apiFetch(`/menu/categories/${id}`, categorySchema, patch(input)),
  archiveCategory: (id: string) => apiFetch(`/menu/categories/${id}`, z.undefined(), remove),

  createItem: (input: CreateMenuItemInput) => apiFetch("/menu/items", menuItemSchema, jsonBody(input)),
  updateItem: (id: string, input: UpdateMenuItemInput) => apiFetch(`/menu/items/${id}`, menuItemSchema, patch(input)),
  archiveItem: (id: string) => apiFetch(`/menu/items/${id}`, z.undefined(), remove),
  uploadItemImage: (id: string, file: File) =>
    apiFetch(`/menu/items/${id}/image`, menuItemSchema, putFile("image", file)),
  removeItemImage: (id: string) => apiFetch(`/menu/items/${id}/image`, z.undefined(), remove),
};
