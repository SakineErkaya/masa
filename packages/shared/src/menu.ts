import { z } from "zod";

// Must match the enums in apps/api/prisma/schema.prisma
export const stationSchema = z.enum(["HOT", "COLD", "BAR"]);
export const allergenSchema = z.enum([
  "GLUTEN",
  "CRUSTACEANS",
  "EGGS",
  "FISH",
  "PEANUTS",
  "SOYBEANS",
  "MILK",
  "NUTS",
  "CELERY",
  "MUSTARD",
  "SESAME",
  "SULPHITES",
  "LUPIN",
  "MOLLUSCS",
]);
// Turkish VAT rates; food is usually 10, alcohol 20
export const vatRateSchema = z.union([z.literal(0), z.literal(1), z.literal(10), z.literal(20)]);

// Money is integer kuruş: 149,90 TL is 14990. Upper bound: 1.000.000 TL, far above any menu price
export const priceKurusSchema = z.number().int("Fiyat kuruş cinsinden tam sayı olmalı").min(0).max(100_000_000);

const nameSchema = z.string().trim().min(1, "Ad girin").max(100);

export const createCategorySchema = z.object({
  name: nameSchema,
  position: z.number().int().min(0).optional(),
});
export const updateCategorySchema = createCategorySchema.partial();

export const createMenuItemSchema = z.object({
  categoryId: z.uuid(),
  name: nameSchema,
  description: z.string().trim().max(500).nullish(),
  priceKurus: priceKurusSchema,
  vatRate: vatRateSchema,
  station: stationSchema,
  // Stored as a set: duplicates are dropped, order doesn't matter
  allergens: z
    .array(allergenSchema)
    .default([])
    .transform((list) => [...new Set(list)]),
  isAvailable: z.boolean().default(true),
  position: z.number().int().min(0).optional(),
});
// PATCH: every field optional, but defaults must not kick in for missing fields
export const updateMenuItemSchema = z.object({
  categoryId: z.uuid().optional(),
  name: nameSchema.optional(),
  description: z.string().trim().max(500).nullish(),
  priceKurus: priceKurusSchema.optional(),
  vatRate: vatRateSchema.optional(),
  station: stationSchema.optional(),
  allergens: z
    .array(allergenSchema)
    .transform((list) => [...new Set(list)])
    .optional(),
  isAvailable: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

// Responses (what the panel and the QR menu read)
export const categorySchema = z.object({ id: z.uuid(), name: z.string(), position: z.number().int() });
export const menuItemSchema = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  name: z.string(),
  description: z.string().nullable(),
  priceKurus: z.number().int(),
  vatRate: vatRateSchema,
  station: stationSchema,
  allergens: z.array(allergenSchema),
  isAvailable: z.boolean(),
  position: z.number().int(),
  imageUrl: z.string().nullable(),
});
export const menuSchema = z.object({
  categories: z.array(categorySchema.extend({ items: z.array(menuItemSchema) })),
});

export type Station = z.infer<typeof stationSchema>;
export type Allergen = z.infer<typeof allergenSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
export type Category = z.infer<typeof categorySchema>;
export type MenuItem = z.infer<typeof menuItemSchema>;
export type Menu = z.infer<typeof menuSchema>;
