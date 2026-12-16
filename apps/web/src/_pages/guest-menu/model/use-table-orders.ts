"use client";

import { orderRefusalSchema, type GuestTableState, type OrderRefusal } from "@repo/shared/ordering";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { fetchTableState, joinTable, placeOrder, startSession, type TableAddress } from "../api/table-orders";
import type { SavedLine } from "./guest-list";
import { isLive } from "./order-status";
import { randomUUID, sendKeyFor } from "./send-key";

// Until live updates over a socket arrive with the kitchen screen
const POLL_MS = 5_000;
const RETRY_AFTER_MS = 1_000;

const NOWHERE: GuestTableState = { isAdmitted: false, joinCode: null, canJoin: false, orders: [] };

export type Outcome = { ok: true } | { ok: false; reason: OrderRefusal["reason"] | null; message: string };

// The phone's standing at its table, kept fresh while an order is on its way.
// code null: the menu was opened without a (valid) table QR, so there is nothing to ask.
export function useTableOrders(slug: string, code: string | null) {
  const [state, setState] = useState(NOWHERE);
  // Goes up when a change (send, join) starts and again when it ends. A poll that saw another
  // number at its start overlapped with a change, so its answer may be from before it: dropped.
  const changes = useRef(0);

  const refresh = useCallback(async () => {
    if (!code) return;
    const before = changes.current;
    try {
      const next = await fetchTableState({ slug, code });
      if (before === changes.current) setState(next);
    } catch {
      // A missed poll changes nothing: the last known state stays, the next one tries again
    }
  }, [slug, code]);

  const live = state.orders.some(isLive);
  useEffect(() => {
    // A phone in a pocket doesn't ask; it catches up as soon as it is looked at again
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    refreshIfVisible();
    document.addEventListener("visibilitychange", refreshIfVisible);
    const timer = live ? setInterval(refreshIfVisible, POLL_MS) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", refreshIfVisible);
      clearInterval(timer);
    };
  }, [live, refresh]);

  async function attempt(action: (table: TableAddress) => Promise<GuestTableState>): Promise<Outcome> {
    if (!code) return { ok: false, reason: null, message: "Masa tanınmadı. Masadaki QR kodu yeniden okutun." };
    const table = { slug, code };
    changes.current++;
    try {
      await startSession(table);
      setState(await action(table));
      return { ok: true };
    } catch (error) {
      const refusal = error instanceof ApiError ? orderRefusalSchema.safeParse(error.body).data : undefined;
      if (refusal) return { ok: false, reason: refusal.reason, message: refusal.message };
      return { ok: false, reason: null, message: "Bağlantı kurulamadı. Tekrar deneyin." };
    } finally {
      changes.current++;
    }
  }

  async function send(lines: readonly SavedLine[], expectedTotalKurus: number): Promise<Outcome> {
    const storageKey = `masa:send:${slug}:${code}`;
    const { key, toSave } = sendKeyFor(storage.get(storageKey), lines, Date.now(), randomUUID);
    storage.set(storageKey, toSave);
    const sendOnce = () =>
      attempt((table) =>
        placeOrder(table, key, {
          lines: lines.map(({ itemId, modifierIds, quantity }) => ({ itemId, modifierIds, quantity })),
          expectedTotalKurus,
        }),
      );
    let outcome = await sendOnce();
    // No answer: the order may have arrived all the same. The key makes asking again safe.
    if (!outcome.ok && !outcome.reason && code) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
      outcome = await sendOnce();
    }
    if (!outcome.ok) void refresh();
    if (outcome.ok) storage.set(storageKey, "");
    // Still nothing: leave the next try to the guest, and say that it is safe
    if (!outcome.ok && !outcome.reason && code) {
      return { ...outcome, message: "Bağlantı kurulamadı. Tekrar gönderin, siparişiniz iki kez gitmez." };
    }
    return outcome;
  }

  const join = (guess: string) => attempt((table) => joinTable(table, guess));

  return { ...state, refresh, send, join };
}

// Browsers may refuse storage (private mode): then the key lives as long as the page
const memory = new Map<string, string>();
const storage = {
  get(key: string): string | null {
    try {
      return memory.get(key) ?? window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    memory.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Kept in memory above
    }
  },
};
