import type { KitchenItem, KitchenTicket } from "@repo/shared/ordering";
import { describe, expect, it } from "vitest";
import { allDay, lastFinished, levelOf, openPortions, ticketsFor } from "./screen";

const NOW = Date.parse("2026-12-21T12:00:00Z");
const minutesAgo = (min: number) => new Date(NOW - min * 60_000).toISOString();

let nextId = 0;
const item = (station: KitchenItem["station"], status: KitchenItem["status"], extra: Partial<KitchenItem> = {}) => ({
  id: `item-${++nextId}`,
  name: "Izgara köfte",
  quantity: 1,
  choices: [],
  note: null,
  station,
  status,
  readyAt: status === "READY" ? minutesAgo(1) : null,
  servedAt: null,
  ...extra,
});
const ticket = (tableName: string, acceptedMin: number, items: KitchenItem[]): KitchenTicket => ({
  orderId: `order-${tableName}`,
  tableId: `table-${tableName}`,
  tableName,
  acceptedAt: minutesAgo(acceptedMin),
  items,
});

describe("ticketsFor", () => {
  const crowded = ticket("Masa 12", 13, [
    item("HOT", "NEW", { quantity: 4, name: "Mercimek çorbası" }),
    item("HOT", "READY", { quantity: 2 }),
    item("COLD", "FIRED", { quantity: 3, name: "Humus" }),
    item("BAR", "READY", { quantity: 2, name: "Ayran" }),
    item("BAR", "SERVED", { name: "Su" }),
    item("HOT", "VOID", { name: "Pide" }),
  ]);

  it("shows a station only its own live lines, oldest ticket first", () => {
    const later = ticket("Masa 1", 2, [item("HOT", "NEW")]);
    const [first, second] = ticketsFor([later, crowded], "HOT", NOW);
    expect(first?.tableName).toBe("Masa 12");
    expect(second?.tableName).toBe("Masa 1");
    expect(first?.groups.map((group) => group.station)).toEqual(["HOT"]);
    expect(first?.groups[0]?.lines.map((line) => [line.quantity, line.isDone])).toEqual([
      [4, false],
      [2, true],
    ]);
  });

  it("tells a cook what the table's other stations are doing", () => {
    const [hot] = ticketsFor([crowded], "HOT", NOW);
    expect(hot?.elsewhere).toEqual([
      { station: "COLD", portions: 3, isReady: false },
      { station: "BAR", portions: 2, isReady: true },
    ]);
  });

  it("bumps a station's open items, and the pass its ready ones", () => {
    const [hot] = ticketsFor([crowded], "HOT", NOW);
    expect(hot?.bumpIds).toHaveLength(1);
    const [pass] = ticketsFor([crowded], "PASS", NOW);
    expect(pass?.bumpIds).toHaveLength(2);
    expect(pass?.groups.map((group) => [group.station, group.isComplete])).toEqual([
      ["HOT", false],
      ["COLD", false],
      ["BAR", true],
    ]);
  });

  it("drops a ticket from a station once its part is ready, and from the pass once it is served", () => {
    const done = ticket("Bahçe 2", 5, [item("HOT", "READY"), item("BAR", "SERVED")]);
    expect(ticketsFor([done], "HOT", NOW)).toEqual([]);
    expect(ticketsFor([done], "PASS", NOW)).toHaveLength(1);
    expect(ticketsFor([ticket("Bahçe 3", 5, [item("HOT", "SERVED")])], "PASS", NOW)).toEqual([]);
  });

  it("counts time from approval with the server's clock", () => {
    const [aged] = ticketsFor([ticket("Masa 4", 17, [item("HOT", "NEW")])], "HOT", NOW);
    expect(aged).toMatchObject({ ageMin: 17, level: "late", isNew: false });
    const [fresh] = ticketsFor([ticket("Masa 5", 0, [item("HOT", "NEW")])], "HOT", NOW);
    expect(fresh).toMatchObject({ ageMin: 0, level: "fresh", isNew: true });
  });
});

it("levelOf turns yellow at 8 minutes and red at 15", () => {
  expect([0, 7, 8, 14, 15].map(levelOf)).toEqual(["fresh", "fresh", "soon", "soon", "late"]);
});

it("openPortions counts what each screen still has to make", () => {
  const tickets = [ticket("Masa 1", 1, [item("HOT", "NEW", { quantity: 3 }), item("BAR", "READY")])];
  expect(openPortions(tickets, "HOT")).toBe(3);
  expect(openPortions(tickets, "BAR")).toBe(0);
  expect(openPortions(tickets, "PASS")).toBe(4);
});

it("allDay adds up the same dish with the same choices, most first", () => {
  const tickets = ticketsFor(
    [
      ticket("Masa 1", 3, [item("HOT", "NEW", { quantity: 2, choices: ["Az pişmiş"] }), item("HOT", "NEW")]),
      ticket("Masa 2", 2, [item("HOT", "NEW", { quantity: 3, choices: ["Az pişmiş"] }), item("HOT", "READY")]),
    ],
    "HOT",
    NOW,
  );
  expect(allDay(tickets).map((row) => [row.portions, row.choices])).toEqual([
    [5, ["Az pişmiş"]],
    [1, []],
  ]);
});

describe("lastFinished", () => {
  it("finds the station's most recently finished part that can still come back", () => {
    const tickets = [
      ticket("Masa 1", 9, [item("HOT", "READY", { readyAt: minutesAgo(3) })]),
      ticket("Masa 2", 8, [item("HOT", "READY", { readyAt: minutesAgo(1) }), item("COLD", "NEW")]),
      ticket("Masa 3", 7, [item("HOT", "READY"), item("HOT", "NEW")]), // still being made
    ];
    expect(lastFinished(tickets, "HOT")?.tableName).toBe("Masa 2");
  });

  it("has nothing once the plates are on the table", () => {
    expect(lastFinished([ticket("Masa 1", 9, [item("HOT", "SERVED")])], "HOT")).toBeNull();
  });
});
