import type { Station } from "@repo/shared/menu";

// The parts of the menu an order depends on
type MenuModifier = { id: string; name: string; priceDeltaKurus: number; isAvailable: boolean };
type MenuGroup = { minSelect: number; maxSelect: number; modifiers: readonly MenuModifier[] };
export type OrderableItem = {
  id: string;
  name: string;
  priceKurus: number;
  vatRate: number;
  station: Station;
  isAvailable: boolean;
  modifierGroups: readonly MenuGroup[];
};

// What the phone sends: ids and counts, never names or prices
export type RequestedLine = { itemId: string; modifierIds: readonly string[]; quantity: number; note?: string };

// What gets stored: a copy of the menu at this moment
export type OrderLine = {
  menuItemId: string;
  name: string;
  unitPriceKurus: number;
  vatRate: number;
  station: Station;
  quantity: number;
  modifiers: { id: string; name: string; priceDeltaKurus: number }[];
  note: string | null;
};

export type LineProblem = "NOT_ON_MENU" | "SOLD_OUT" | "CHOICES_INVALID";
export type BuiltOrder =
  | { ok: true; lines: OrderLine[]; totalKurus: number }
  | { ok: false; problems: { line: number; problem: LineProblem }[] };

// All or nothing: one bad line refuses the order, so a table never gets half of what it asked for.
// Every problem is reported at once, not just the first.
export function buildOrder(requested: readonly RequestedLine[], menu: readonly OrderableItem[]): BuiltOrder {
  const lines: OrderLine[] = [];
  const problems: { line: number; problem: LineProblem }[] = [];
  requested.forEach((request, line) => {
    const result = buildLine(request, menu);
    if (typeof result === "string") problems.push({ line, problem: result });
    else lines.push(result);
  });
  if (problems.length > 0) return { ok: false, problems };
  return { ok: true, lines, totalKurus: totalKurus(lines) };
}

export const totalKurus = (lines: readonly Pick<OrderLine, "unitPriceKurus" | "quantity">[]) =>
  lines.reduce((sum, line) => sum + line.unitPriceKurus * line.quantity, 0);

function buildLine(request: RequestedLine, menu: readonly OrderableItem[]): OrderLine | LineProblem {
  const item = menu.find(({ id }) => id === request.itemId);
  if (!item) return "NOT_ON_MENU";
  if (!item.isAvailable) return "SOLD_OUT";
  const modifiers = chooseModifiers(item, request.modifierIds);
  if (!modifiers) return "CHOICES_INVALID";
  return {
    menuItemId: item.id,
    name: item.name,
    unitPriceKurus: modifiers.reduce((sum, modifier) => sum + modifier.priceDeltaKurus, item.priceKurus),
    vatRate: item.vatRate,
    station: item.station,
    quantity: request.quantity,
    modifiers: modifiers.map(({ id, name, priceDeltaKurus }) => ({ id, name, priceDeltaKurus })),
    note: cleanNote(request.note),
  };
}

// One line of plain words: line breaks, tabs and invisible characters become single spaces,
// so a note can't push the kitchen's ticket around. Nothing left: no note.
export function cleanNote(raw: string | undefined): string | null {
  const note = (raw ?? "").replace(/[\p{Cc}\p{Cf}\p{Z}\s]+/gu, " ").trim();
  return note === "" ? null : note;
}

// The chosen modifiers in menu order; null if any is unknown, repeated or sold out,
// or a group got too few or too many
function chooseModifiers(item: OrderableItem, ids: readonly string[]): MenuModifier[] | null {
  const chosen: MenuModifier[] = [];
  for (const group of item.modifierGroups) {
    const inGroup = group.modifiers.filter(({ id }) => ids.includes(id));
    if (inGroup.length < group.minSelect || inGroup.length > group.maxSelect) return null;
    chosen.push(...inGroup);
  }
  // Fewer found than asked: an id was repeated or belongs to no group of this item
  if (chosen.length !== ids.length) return null;
  return chosen.every(({ isAvailable }) => isAvailable) ? chosen : null;
}
