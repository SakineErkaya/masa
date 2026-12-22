import type { GuestOrder, OrderState } from "@repo/shared/ordering";
import { describe, expect, it } from "vitest";
import type { ListLine } from "./guest-list";
import { isLive, orderedTotal, whyNotSendable } from "./order-status";

const order = (state: OrderState, totalKurus = 1_000): GuestOrder => ({
  id: "o",
  state,
  createdAt: "2026-12-16T12:00:00.000Z",
  totalKurus,
  items: [],
});
const line = (key: string, problem: string | null = null): ListLine => ({
  key,
  name: key,
  quantity: 1,
  choices: [],
  note: "",
  dish: null,
  totalKurus: 1_000,
  problem,
});

describe("whyNotSendable", () => {
  it("lets a clean list go, also next to orders already accepted", () => {
    expect(whyNotSendable([line("a")], [])).toBeNull();
    expect(whyNotSendable([line("a")], [order("PREPARING"), order("REJECTED")])).toBeNull();
  });

  it("holds back a list the API would refuse", () => {
    expect(whyNotSendable([line("a")], [order("WAITING")])).toMatch(/onayı bekliyor/);
    expect(whyNotSendable([line("a"), line("b", "Bugün tükendi")], [])).toMatch(/çıkarın/);
    expect(whyNotSendable(Array.from({ length: 31 }, (_, i) => line(`${i}`)), [])).toMatch(/en fazla 30/);
  });
});

it("orderedTotal leaves refused orders out", () => {
  expect(orderedTotal([order("SERVED", 5_000), order("WAITING", 2_000), order("REJECTED", 9_000)])).toBe(7_000);
});

it("isLive is true until nothing can change any more", () => {
  const live = (["WAITING", "RECEIVED", "PREPARING", "READY"] as const).map((state) => isLive(order(state)));
  const done = (["SERVED", "REJECTED", "CANCELLED"] as const).map((state) => isLive(order(state)));
  expect([live, done]).toEqual([[true, true, true, true], [false, false, false]]);
});
