import type { Allergen, Station } from "@repo/shared/menu";

export const stationLabel: Record<Station, string> = { HOT: "Sıcak", COLD: "Soğuk", BAR: "Bar" };

// Wording follows the Turkish Food Codex allergen list
export const allergenLabel: Record<Allergen, string> = {
  GLUTEN: "Gluten",
  CRUSTACEANS: "Kabuklular",
  EGGS: "Yumurta",
  FISH: "Balık",
  PEANUTS: "Yer fıstığı",
  SOYBEANS: "Soya",
  MILK: "Süt",
  NUTS: "Sert kabuklu meyveler",
  CELERY: "Kereviz",
  MUSTARD: "Hardal",
  SESAME: "Susam",
  SULPHITES: "Sülfitler",
  LUPIN: "Acı bakla",
  MOLLUSCS: "Yumuşakçalar",
};

// Always the same order (the official list's), whatever order they were ticked in
const allergenOrder = Object.keys(allergenLabel) as Allergen[];
export function allergenNames(allergens: readonly Allergen[]): string {
  return allergenOrder
    .filter((a) => allergens.includes(a))
    .map((a) => allergenLabel[a])
    .join(", ");
}

export const vatRates = [0, 1, 10, 20] as const;
