import type { Dish } from "./dish";

export type ChoiceGroup = Dish["modifierGroups"][number];

const availableCount = (group: ChoiceGroup) => group.modifiers.filter((modifier) => modifier.isAvailable).length;

const chosenIn = (group: ChoiceGroup, chosen: readonly string[]) =>
  group.modifiers.filter((modifier) => chosen.includes(modifier.id));

// Why a dish can't be added right now, in the guest's words; null: it can.
// A required group may have run out of choices (no "Orta" and no "İyi pişmiş" left).
export function whyUnavailable(dish: Dish): string | null {
  if (!dish.isAvailable) return "Bugün tükendi";
  const stuck = dish.modifierGroups.find((group) => availableCount(group) < group.minSelect);
  return stuck ? `${stuck.name}: seçenek kalmadı` : null;
}

// The first group that still needs an answer
export const unansweredGroup = (dish: Dish, chosen: readonly string[]) =>
  dish.modifierGroups.find((group) => chosenIn(group, chosen).length < group.minSelect);

// One choice behaves like a radio button: a new one replaces the old one
export const isSingleChoice = (group: ChoiceGroup) => group.maxSelect === 1;
export const isFull = (group: ChoiceGroup, chosen: readonly string[]) =>
  chosenIn(group, chosen).length >= group.maxSelect;

export function toggleChoice(group: ChoiceGroup, chosen: readonly string[], id: string): string[] {
  const without = chosen.filter((other) => other !== id);
  // Tapping a chosen one takes it back, unless an answer is required
  if (chosen.includes(id)) return isSingleChoice(group) && group.minSelect > 0 ? [...chosen] : without;
  if (isSingleChoice(group)) {
    const inGroup = new Set(group.modifiers.map((modifier) => modifier.id));
    return [...chosen.filter((other) => !inGroup.has(other)), id];
  }
  return isFull(group, chosen) ? [...chosen] : [...chosen, id];
}

// "Birini seçin", "En fazla 3", "2-4 seçim"
export function groupHint({ minSelect, maxSelect }: ChoiceGroup): string {
  if (minSelect === 0) return maxSelect === 1 ? "İsteğe bağlı" : `İsteğe bağlı, en fazla ${maxSelect}`;
  if (maxSelect === 1) return "Birini seçin";
  return minSelect === maxSelect ? `${minSelect} seçim yapın` : `${minSelect}-${maxSelect} seçim yapın`;
}

// Choices in menu order, whatever order they were tapped in
export const chosenModifiers = (dish: Dish, chosen: readonly string[]) =>
  dish.modifierGroups.flatMap((group) => chosenIn(group, chosen));

// Whole kuruş: an item's price plus its extras
export const unitPrice = (dish: Dish, chosen: readonly string[]) =>
  chosenModifiers(dish, chosen).reduce((sum, modifier) => sum + modifier.priceDeltaKurus, dish.priceKurus);
