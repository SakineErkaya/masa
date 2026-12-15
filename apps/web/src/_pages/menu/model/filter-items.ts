import type { Station } from "@repo/shared/menu";
import {
  missingAllergens,
  missingDescription,
  needsCheck,
  type FullMenuItem,
  type MenuCategory,
  type MenuLink,
} from "@/entities/menu";
import { matchesSearch } from "@/shared/lib";

export type MenuFilters = {
  status: "all" | "on-sale" | "sold-out";
  station: "all" | Station;
  check: "all" | "any" | "description" | "allergens";
};

export const noFilters: MenuFilters = { status: "all", station: "all", check: "all" };

export function filtersFromLink({ durum, kontrol }: MenuLink): MenuFilters {
  return {
    ...noFilters,
    status: durum === "tukendi" ? "sold-out" : durum === "satista" ? "on-sale" : "all",
    check: kontrol === "eksik" ? "any" : "all",
  };
}

export const countActive = (filters: MenuFilters) =>
  Object.values(filters).filter((value) => value !== "all").length;

export type MenuRow = FullMenuItem & { categoryName: string };

// Flattens the menu into table rows; no categoryId means the whole menu
export function toRows(categories: MenuCategory[], categoryId?: string): MenuRow[] {
  return categories
    .filter((category) => categoryId === undefined || category.id === categoryId)
    .flatMap((category) => category.items.map((item) => ({ ...item, categoryName: category.name })));
}

const checks = {
  all: () => true,
  any: needsCheck,
  description: missingDescription,
  allergens: missingAllergens,
} as const;

export function filterRows(rows: MenuRow[], filters: MenuFilters, search: string): MenuRow[] {
  return rows.filter(
    (row) =>
      (filters.status === "all" || row.isAvailable === (filters.status === "on-sale")) &&
      (filters.station === "all" || row.station === filters.station) &&
      checks[filters.check](row) &&
      // The description counts too: "cheddar" finds the burger
      matchesSearch(`${row.name} ${row.description ?? ""}`, search),
  );
}
