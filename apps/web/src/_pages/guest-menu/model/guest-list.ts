import { MAX_LINE_QUANTITY, MAX_NOTE_LENGTH } from "@repo/shared/ordering";
import { z } from "zod";
import { chosenModifiers, unansweredGroup, unitPrice, whyUnavailable } from "./choices";
import type { Dish } from "./dish";

// What stays on the phone. No prices: they always come from the menu as it is now.
// The name is kept only to say which dish has left the menu.
const savedLineSchema = z.object({
  itemId: z.string(),
  name: z.string(),
  modifierIds: z.array(z.string()),
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
  // "soğansız". Lists saved before notes existed have none.
  note: z.string().max(MAX_NOTE_LENGTH).optional(),
});
export const savedListSchema = z.object({ savedAt: z.number(), lines: z.array(savedLineSchema) });
export type SavedLine = z.infer<typeof savedLineSchema>;

// Two burgers cooked differently are two lines, and so are one with onions and one without
export const lineKey = (line: SavedLine) =>
  [line.itemId, ...[...line.modifierIds].sort()].join("+") + (line.note ? `#${line.note}` : "");

// One line of words, as the kitchen will read it (the API tidies it the same way)
export const tidyNote = (note: string) => note.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE_LENGTH);

export function addLine(lines: readonly SavedLine[], added: SavedLine): SavedLine[] {
  const key = lineKey(added);
  if (!lines.some((line) => lineKey(line) === key)) return [...lines, added];
  return lines.map((line) =>
    lineKey(line) === key ? { ...line, quantity: Math.min(line.quantity + added.quantity, MAX_LINE_QUANTITY) } : line,
  );
}

// A line that now reads like another one joins it
export function setNote(lines: readonly SavedLine[], key: string, note: string): SavedLine[] {
  const tidy = tidyNote(note);
  return lines
    .map((line) => (lineKey(line) === key ? { ...line, note: tidy || undefined } : line))
    .reduce<SavedLine[]>((joined, line) => addLine(joined, line), []);
}

// 0 removes the line
export function setQuantity(lines: readonly SavedLine[], key: string, quantity: number): SavedLine[] {
  return lines.flatMap((line) => {
    if (lineKey(line) !== key) return [line];
    return quantity < 1 ? [] : [{ ...line, quantity: Math.min(quantity, MAX_LINE_QUANTITY) }];
  });
}

export type ListLine = {
  key: string;
  name: string;
  quantity: number;
  choices: string[];
  note: string;
  dish: Dish | null;
  totalKurus: number;
  // Why it can't be ordered as it stands; null: fine
  problem: string | null;
};

// The saved list read against today's menu. A line with a problem stays visible but costs nothing.
export function readList(lines: readonly SavedLine[], dishes: readonly Dish[]): ListLine[] {
  return lines.map((line) => {
    const base = { key: lineKey(line), name: line.name, quantity: line.quantity, note: line.note ?? "" };
    const dish = dishes.find(({ id }) => id === line.itemId);
    if (!dish) return { ...base, choices: [], dish: null, totalKurus: 0, problem: "Artık menüde yok" };

    const modifiers = chosenModifiers(dish, line.modifierIds);
    const choicesChanged =
      modifiers.length !== line.modifierIds.length ||
      modifiers.some((modifier) => !modifier.isAvailable) ||
      unansweredGroup(dish, line.modifierIds) !== undefined;
    const problem = whyUnavailable(dish) ?? (choicesChanged ? "Seçenekleri değişti, yeniden ekleyin" : null);
    return {
      ...base,
      name: dish.name,
      choices: modifiers.map((modifier) => modifier.name),
      dish,
      totalKurus: problem ? 0 : unitPrice(dish, line.modifierIds) * line.quantity,
      problem,
    };
  });
}
