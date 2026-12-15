import { createMenuItemSchema, type Allergen, type CreateMenuItemInput, type MenuItem, type Station } from "@repo/shared/menu";
import { formatKurusPlain, parseTlToKurus } from "@repo/shared/money";
import { z } from "zod";

// What the form edits: price stays a string ("349,90") until submit, so typing is never fought
export type ItemFormValues = {
  categoryId: string;
  name: string;
  description: string;
  price: string;
  vatRate: CreateMenuItemInput["vatRate"];
  station: Station;
  allergens: Allergen[];
};

export type FieldErrors = Partial<Record<string, string[]>>;

export function emptyItemForm(categoryId: string): ItemFormValues {
  // Most dishes: 10% VAT, hot kitchen
  return { categoryId, name: "", description: "", price: "", vatRate: 10, station: "HOT", allergens: [] };
}

export function itemToForm(item: MenuItem): ItemFormValues {
  return {
    categoryId: item.categoryId,
    name: item.name,
    description: item.description ?? "",
    price: formatKurusPlain(item.priceKurus),
    vatRate: item.vatRate,
    station: item.station,
    allergens: item.allergens,
  };
}

// Same schema the API validates with, so the client cannot accept what the server rejects
export function toItemInput(
  values: ItemFormValues,
): { ok: true; input: CreateMenuItemInput } | { ok: false; errors: FieldErrors } {
  const priceKurus = parseTlToKurus(values.price);
  const parsed = createMenuItemSchema.safeParse({
    categoryId: values.categoryId,
    name: values.name,
    description: values.description.trim() || null,
    // A readable stand-in, so the other fields are still checked and all errors show at once
    priceKurus: priceKurus ?? 0,
    vatRate: values.vatRate,
    station: values.station,
    allergens: values.allergens,
  });
  const errors: FieldErrors = parsed.success ? {} : z.flattenError(parsed.error).fieldErrors;
  if (priceKurus === null) errors.priceKurus = ["Fiyatı 149,90 gibi yazın"];
  if (!parsed.success || priceKurus === null) return { ok: false, errors };
  return { ok: true, input: parsed.data };
}
