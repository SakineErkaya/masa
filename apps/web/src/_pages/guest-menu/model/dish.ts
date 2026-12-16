import type { PublicMenu } from "@repo/shared/menu";

export type GuestCategory = PublicMenu["categories"][number];
export type Dish = GuestCategory["items"][number] & { categoryId: string };

// The wheel is one long row of dishes; categories are just places on it
export function dishesOf(categories: readonly GuestCategory[]): Dish[] {
  return categories.flatMap((category) => category.items.map((item) => ({ ...item, categoryId: category.id })));
}

// Font size for a dish name, in CSS. The longest word must fit the line (a letter is about 0.55em
// wide), and a long name gets smaller so it stays within about three lines.
export function nameSize(name: string): string {
  const longestWord = Math.max(...name.split(/\s+/).map((word) => word.length));
  const widest = (100 / (longestWord * 0.55)).toFixed(1);
  const cap = name.length > 64 ? 1.5 : name.length > 40 ? 2 : name.length > 24 ? 2.75 : 4;
  // dvh: on a short screen the name must leave room for the plate
  // Never smaller than the description below it
  return `max(1.375rem, min(${cap}rem, 14cqw, ${cap * 1.9}dvh, ${widest}cqw))`;
}
