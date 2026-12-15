import { stationSchema, type Menu, type MenuItem } from "@repo/shared/menu";

// The menu as GET /menu returns it: items also carry their modifier groups
export type MenuCategory = Menu["categories"][number];
export type FullMenuItem = MenuCategory["items"][number];

// What a person should look at before service. No allergens may be correct (tea has none),
// so this asks for a check; it is not an error.
export const missingDescription = (item: MenuItem) => !item.description;
export const missingAllergens = (item: MenuItem) => item.allergens.length === 0;
export const needsCheck = (item: MenuItem) => missingDescription(item) || missingAllergens(item);

export type PriceStats = { min: number; average: number; max: number };

// null for an empty list: "0,00 ₺" would look like a real price
function priceStats(items: readonly MenuItem[]): PriceStats | null {
  if (items.length === 0) return null;
  const prices = items.map((item) => item.priceKurus);
  const total = prices.reduce((sum, price) => sum + price, 0);
  // Rounded to a whole kuruş: money never leaves integers
  return { min: Math.min(...prices), average: Math.round(total / prices.length), max: Math.max(...prices) };
}

// The numbers of any set of items: the whole menu or one category
export function summarizeItems(items: readonly MenuItem[]) {
  const onSaleCount = items.filter((item) => item.isAvailable).length;
  return {
    itemCount: items.length,
    onSaleCount,
    soldOutCount: items.length - onSaleCount,
    needsCheckCount: items.filter(needsCheck).length,
    prices: priceStats(items),
    stations: stationSchema.options.map((station) => ({
      station,
      itemCount: items.filter((item) => item.station === station).length,
    })),
  };
}
