import { z } from "zod";
import type { Role } from "./auth.js";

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
// Sold out or back: the kitchen may do this, but nothing else on the menu
export const AVAILABILITY_SETTERS = ["OWNER", "MANAGER", "KITCHEN"] as const satisfies Role[];
export const canSetAvailability = (role: Role) => (AVAILABILITY_SETTERS as readonly Role[]).includes(role);
export const setAvailabilitySchema = z.object({ isAvailable: z.boolean() });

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

// Item photo: the web form checks these before uploading, the API enforces them
export const ITEM_IMAGE_MAX_BYTES = 8 * 1024 * 1024;
export const ITEM_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

// Modifier groups: reusable choices attached to many items ("Pişme derecesi", "Ekstralar")
const selectCountSchema = z.number().int().min(0).max(20);
const selectRangeMessage = "En fazla seçim, en az seçimden küçük olamaz";

export const createModifierGroupSchema = z
  .object({
    name: nameSchema,
    // 0: optional group; 1 or more: the guest must choose
    minSelect: selectCountSchema.default(0),
    maxSelect: selectCountSchema.min(1, "En az 1 seçime izin verin").default(1),
    position: z.number().int().min(0).optional(),
  })
  .refine((g) => g.maxSelect >= g.minSelect, { message: selectRangeMessage, path: ["maxSelect"] });
// PATCH: the range can only be checked against the stored values, so the service does it
export const updateModifierGroupSchema = z.object({
  name: nameSchema.optional(),
  minSelect: selectCountSchema.optional(),
  maxSelect: selectCountSchema.min(1, "En az 1 seçime izin verin").optional(),
  position: z.number().int().min(0).optional(),
});

export const createModifierSchema = z.object({
  name: nameSchema,
  // Added to the item's price, VAT included; a choice never lowers the price
  priceDeltaKurus: priceKurusSchema.default(0),
  isAvailable: z.boolean().default(true),
  position: z.number().int().min(0).optional(),
});
export const updateModifierSchema = z.object({
  name: nameSchema.optional(),
  priceDeltaKurus: priceKurusSchema.optional(),
  isAvailable: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

// Replaces an item's groups in one go; array order is display order
export const setItemModifierGroupsSchema = z.object({
  groupIds: z
    .array(z.uuid())
    .max(20)
    .transform((ids) => [...new Set(ids)]),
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
  // Square WebP files; null: the item has no photo
  image: z.object({ url: z.string(), thumbnailUrl: z.string() }).nullable(),
});
export const modifierSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceDeltaKurus: z.number().int(),
  isAvailable: z.boolean(),
  position: z.number().int(),
});
export const modifierGroupSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  minSelect: z.number().int(),
  maxSelect: z.number().int(),
  position: z.number().int(),
  modifiers: z.array(modifierSchema),
});
// The full menu carries each item's groups (what a guest chooses from); item write endpoints
// keep returning the bare item
export const menuSchema = z.object({
  categories: z.array(
    categorySchema.extend({
      items: z.array(menuItemSchema.extend({ modifierGroups: z.array(modifierGroupSchema) })),
    }),
  ),
});

// What a guest gets without signing in (GET /public/restaurants/:slug/menu). The API parses its
// answer with this schema, which drops every field not listed here. pick(), not omit(): a field
// added to the panel's menu later stays private until it is listed here on purpose.
const publicModifierSchema = modifierSchema.pick({ id: true, name: true, priceDeltaKurus: true, isAvailable: true });
const publicModifierGroupSchema = modifierGroupSchema
  .pick({ id: true, name: true, minSelect: true, maxSelect: true })
  .extend({ modifiers: z.array(publicModifierSchema) });
const publicMenuItemSchema = menuItemSchema
  .pick({
    id: true,
    name: true,
    description: true,
    priceKurus: true,
    allergens: true,
    isAvailable: true,
    image: true,
  })
  .extend({ modifierGroups: z.array(publicModifierGroupSchema) });
export const publicMenuSchema = z.object({
  restaurant: z.object({ name: z.string(), currency: z.string() }),
  // In display order; categories without items are left out
  categories: z.array(
    categorySchema.pick({ id: true, name: true }).extend({ items: z.array(publicMenuItemSchema) }),
  ),
});

export type Station = z.infer<typeof stationSchema>;
export type Allergen = z.infer<typeof allergenSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateMenuItemInput = z.infer<typeof createMenuItemSchema>;
export type UpdateMenuItemInput = z.infer<typeof updateMenuItemSchema>;
export type SetAvailabilityInput = z.infer<typeof setAvailabilitySchema>;
export type Category = z.infer<typeof categorySchema>;
export type MenuItem = z.infer<typeof menuItemSchema>;
export type Menu = z.infer<typeof menuSchema>;
export type PublicMenu = z.infer<typeof publicMenuSchema>;
export type CreateModifierGroupInput = z.infer<typeof createModifierGroupSchema>;
export type UpdateModifierGroupInput = z.infer<typeof updateModifierGroupSchema>;
export type CreateModifierInput = z.infer<typeof createModifierSchema>;
export type UpdateModifierInput = z.infer<typeof updateModifierSchema>;
export type SetItemModifierGroupsInput = z.infer<typeof setItemModifierGroupsSchema>;
export type Modifier = z.infer<typeof modifierSchema>;
export type ModifierGroup = z.infer<typeof modifierGroupSchema>;
