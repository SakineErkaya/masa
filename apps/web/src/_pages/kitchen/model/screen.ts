import type { Station } from "@repo/shared/menu";
import type { ItemStatus, KitchenItem, KitchenTicket } from "@repo/shared/ordering";

// A station's own screen, or the pass, where whole tables come together and leave
export type Screen = Station | "PASS";
export const SCREENS: readonly Screen[] = ["HOT", "COLD", "BAR", "PASS"];
export const STATIONS: readonly Station[] = ["HOT", "COLD", "BAR"];

// Minutes since approval at which a ticket header turns yellow, then red
export const SOON_AFTER_MIN = 8;
export const LATE_AFTER_MIN = 15;
// A ticket keeps its "Yeni" tag this long
export const NEW_FOR_MS = 60_000;

export type Level = "fresh" | "soon" | "late";

const isOpen = (status: ItemStatus) => status === "NEW" || status === "FIRED";
// Still the kitchen's business: not on the table yet and not cancelled
const isLive = (status: ItemStatus) => isOpen(status) || status === "READY";
const portions = (items: readonly KitchenItem[]) => items.reduce((sum, item) => sum + item.quantity, 0);

export type Line = KitchenItem & { isDone: boolean };
export type StationGroup = { station: Station; lines: Line[]; isComplete: boolean; portions: number };
// What the table's other stations are doing, for a cook who sees only their own part
export type Elsewhere = { station: Station; portions: number; isReady: boolean };

export type ScreenTicket = {
  orderId: string;
  tableName: string;
  acceptedAt: string;
  ageMin: number;
  level: Level;
  isNew: boolean;
  // Station screens: one group, their own. Pass: every station of the table.
  groups: StationGroup[];
  elsewhere: Elsewhere[];
  // What the check button moves: open items to READY (station), ready items to SERVED (pass)
  bumpIds: string[];
};

export function levelOf(ageMin: number): Level {
  if (ageMin >= LATE_AFTER_MIN) return "late";
  return ageMin >= SOON_AFTER_MIN ? "soon" : "fresh";
}

function groupOf(station: Station, items: readonly KitchenItem[]): StationGroup | null {
  const live = items.filter((item) => item.station === station && isLive(item.status));
  if (live.length === 0) return null;
  return {
    station,
    lines: live.map((item) => ({ ...item, isDone: item.status === "READY" })),
    isComplete: live.every((item) => item.status === "READY"),
    portions: portions(live),
  };
}

// A station sees a ticket while it has something to make; the pass while anything is still owed
function isOnScreen(ticket: KitchenTicket, screen: Screen) {
  return screen === "PASS"
    ? ticket.items.some((item) => isLive(item.status))
    : ticket.items.some((item) => item.station === screen && isOpen(item.status));
}

// The tickets of one screen, oldest first. nowMs is the server's clock, so a tablet whose own
// clock is off still shows the right waiting times.
export function ticketsFor(tickets: readonly KitchenTicket[], screen: Screen, nowMs: number): ScreenTicket[] {
  return tickets
    .filter((ticket) => isOnScreen(ticket, screen))
    .sort((a, b) => Date.parse(a.acceptedAt) - Date.parse(b.acceptedAt))
    .map((ticket) => {
      const waitedMs = Math.max(0, nowMs - Date.parse(ticket.acceptedAt));
      const ageMin = Math.floor(waitedMs / 60_000);
      const stations = screen === "PASS" ? STATIONS : [screen];
      const groups = stations.flatMap((station) => groupOf(station, ticket.items) ?? []);
      const elsewhere =
        screen === "PASS"
          ? []
          : STATIONS.filter((station) => station !== screen).flatMap((station) => {
              const group = groupOf(station, ticket.items);
              return group ? [{ station, portions: group.portions, isReady: group.isComplete }] : [];
            });
      const bumpIds = ticket.items
        .filter((item) => (screen === "PASS" ? item.status === "READY" : item.station === screen && isOpen(item.status)))
        .map((item) => item.id);
      return {
        orderId: ticket.orderId,
        tableName: ticket.tableName,
        acceptedAt: ticket.acceptedAt,
        ageMin,
        level: levelOf(ageMin),
        isNew: waitedMs < NEW_FOR_MS,
        groups,
        elsewhere,
        bumpIds,
      };
    });
}

// Portions still to make, for the screen buttons in the top bar
export function openPortions(tickets: readonly KitchenTicket[], screen: Screen): number {
  return portions(
    tickets.flatMap((ticket) =>
      ticket.items.filter((item) =>
        screen === "PASS" ? isLive(item.status) : item.station === screen && isOpen(item.status),
      ),
    ),
  );
}

// Same dish with the same choices: cooked together, counted together
export const dishKey = (item: Pick<KitchenItem, "name" | "choices">) => [item.name, ...item.choices].join("\u0000");

export type AllDayRow = { key: string; name: string; choices: string[]; portions: number };

// "Toplam bekleyen": what this screen still has to make across all tickets, most first
export function allDay(screenTickets: readonly ScreenTicket[]): AllDayRow[] {
  const rows = new Map<string, AllDayRow>();
  for (const ticket of screenTickets) {
    for (const line of ticket.groups.flatMap((group) => group.lines)) {
      if (line.isDone) continue;
      const key = dishKey(line);
      const row = rows.get(key) ?? { key, name: line.name, choices: line.choices, portions: 0 };
      row.portions += line.quantity;
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort((a, b) => b.portions - a.portions || a.name.localeCompare(b.name, "tr"));
}

// "Son biten" on a station: the ticket whose part was finished last and isn't served yet, so it
// can still come back. Its READY items go back to FIRED. The pass has none: served can't return.
export function lastFinished(
  tickets: readonly KitchenTicket[],
  station: Station,
): { tableName: string; itemIds: string[] } | null {
  let best: { tableName: string; itemIds: string[]; at: number } | null = null;
  for (const ticket of tickets) {
    const mine = ticket.items.filter((item) => item.station === station && item.status !== "VOID");
    const ready = mine.filter((item) => item.status === "READY");
    if (ready.length === 0 || mine.some((item) => isOpen(item.status))) continue;
    const at = Math.max(...ready.map((item) => (item.readyAt ? Date.parse(item.readyAt) : 0)));
    if (!best || at > best.at) best = { tableName: ticket.tableName, itemIds: ready.map((item) => item.id), at };
  }
  return best && { tableName: best.tableName, itemIds: best.itemIds };
}
