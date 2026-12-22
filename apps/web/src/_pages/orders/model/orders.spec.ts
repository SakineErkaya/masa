import type { ItemStatus, OrderState, StaffOrder } from "@repo/shared/ordering";
import { describe, expect, it } from "vitest";
import { countIn, filterOrders, formatMinutes, itemSummary, minutesBetween } from "./order-list";
import { nextItemStep, nextOrderStep } from "./order-steps";

function order(state: OrderState, statuses: ItemStatus[] = ["NEW"], tableName = "Masa 1"): StaffOrder {
  return {
    id: `${tableName}-${state}`,
    state,
    createdAt: "2026-12-16T12:00:00.000Z",
    totalKurus: 1_000,
    tableId: "t",
    tableName,
    items: statuses.map((status, i) => ({
      id: `i${i}`,
      menuItemId: "m",
      name: i === 0 ? "Çorba" : "Ayran",
      quantity: i + 1,
      choices: [],
      note: null,
      unitPriceKurus: 1_000,
      isCancelled: status === "VOID",
      vatRate: 10,
      station: "HOT",
      status,
    })),
  };
}

describe("nextOrderStep", () => {
  it("moves only the items that are furthest behind", () => {
    expect(nextOrderStep(order("PREPARING", ["READY", "NEW", "FIRED"]), "OWNER")).toMatchObject({ to: "FIRED", itemIds: ["i1"] });
    expect(nextOrderStep(order("PREPARING", ["FIRED", "FIRED", "READY"]), "OWNER")).toMatchObject({
      to: "READY",
      itemIds: ["i0", "i1"],
    });
    expect(nextOrderStep(order("READY", ["SERVED", "READY", "VOID"]), "OWNER")).toMatchObject({ to: "SERVED", itemIds: ["i1"] });
  });

  it("offers nothing when everything is done", () => {
    expect(nextOrderStep(order("SERVED", ["SERVED", "VOID"]), "OWNER")).toBeNull();
    expect(nextOrderStep(order("CANCELLED", ["VOID"]), "OWNER")).toBeNull();
  });

  it("offers each role only its own work", () => {
    expect(nextOrderStep(order("WAITING"), "WAITER")).toMatchObject({ kind: "accept" });
    expect(nextOrderStep(order("WAITING"), "KITCHEN")).toBeNull();
    expect(nextOrderStep(order("RECEIVED"), "KITCHEN")).toMatchObject({ to: "FIRED" });
    expect(nextOrderStep(order("RECEIVED"), "CASHIER")).toBeNull();
    expect(nextItemStep({ id: "x", status: "FIRED" }, "CASHIER")).toBeNull();
    // Whoever runs the pass hands plates over, kitchen included
    expect(nextItemStep({ id: "x", status: "READY" }, "KITCHEN")).toMatchObject({ to: "SERVED" });
    expect(nextItemStep({ id: "x", status: "READY" }, "WAITER")).toMatchObject({ to: "SERVED", itemIds: ["x"] });
  });
});

describe("the list", () => {
  const orders = [order("WAITING"), order("READY", ["READY", "READY"], "Masa 2"), order("SERVED", ["SERVED"], "Masa 3")];

  it("shows unfinished work by default and searches tables and dishes", () => {
    expect(filterOrders(orders, "open", "").map((o) => o.tableName)).toEqual(["Masa 1", "Masa 2"]);
    expect(filterOrders(orders, "all", "").length).toBe(3);
    expect(filterOrders(orders, "SERVED", "").map((o) => o.tableName)).toEqual(["Masa 3"]);
    expect(filterOrders(orders, "all", "ayran").map((o) => o.tableName)).toEqual(["Masa 2"]);
    expect(filterOrders(orders, "all", "masa 3").map((o) => o.tableName)).toEqual(["Masa 3"]);
  });

  it("counts and describes", () => {
    expect(countIn(orders, "WAITING", "READY")).toBe(2);
    expect(itemSummary(order("PREPARING", ["FIRED", "NEW"]))).toBe("1 × Çorba, 2 × Ayran");
    expect(itemSummary(order("PREPARING", ["VOID", "NEW"]))).toBe("2 × Ayran");
  });
});

it("formats waiting times, never negative ones", () => {
  expect(minutesBetween("2026-12-16T12:00:00.000Z", "2026-12-16T12:04:59.000Z")).toBe(4);
  expect(minutesBetween("2026-12-16T12:00:05.000Z", "2026-12-16T12:00:00.000Z")).toBe(0);
  expect([0, 7, 60, 95].map(formatMinutes)).toEqual(["Şimdi", "7 dk", "1 sa", "1 sa 35 dk"]);
});
