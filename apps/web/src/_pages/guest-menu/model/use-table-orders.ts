"use client";

import { orderRefusalSchema, type GuestTableState, type OrderRefusal, type WaiterCallReason } from "@repo/shared/ordering";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { coalesce, randomUUID } from "@/shared/lib";
import { useLiveUpdates } from "@/shared/realtime";
import {
  callWaiter,
  cancelCall,
  fetchTableState,
  getTableTicket,
  joinTable,
  placeOrder,
  startSession,
  type TableAddress,
} from "../api/table-orders";
import type { SavedLine } from "./guest-list";
import { isLive } from "./order-status";
import { sendKeyFor } from "./send-key";

// Live updates bring changes at once; polling is the safety net, tighter while they are down
const POLL_LIVE_MS = 30_000;
const POLL_OFFLINE_MS = 5_000;
const RETRY_AFTER_MS = 1_000;

const NOWHERE: GuestTableState = { isAdmitted: false, joinCode: null, canJoin: false, call: null, closed: null, orders: [] };

export type Outcome = { ok: true } | { ok: false; reason: OrderRefusal["reason"] | null; message: string };

// The phone's standing at its table, kept fresh while an order is on its way.
// code null: the menu was opened without a (valid) table QR, so there is nothing to ask.
export function useTableOrders(slug: string, code: string | null) {
  const [state, setState] = useState(NOWHERE);
  // Goes up when a change (send, join) starts and again when it ends. A poll that saw another
  // number at its start overlapped with a change, so its answer may be from before it: dropped.
  const changes = useRef(0);

  // One request at a time: a burst of events ends in one state, never an older one on top
  const refresh = useMemo(
    () =>
      coalesce(async () => {
        if (!code) return;
        const before = changes.current;
        try {
          const next = await fetchTableState({ slug, code });
          if (before === changes.current) setState(next);
        } catch {
          // A missed poll changes nothing: the last known state stays, the next one tries again
        }
      }),
    [slug, code],
  );

  // Something the staff will answer (an order on its way, a waiter called), or a table that is
  // open: its closing brings the thank-you while the phone is still on the table
  const live = state.orders.some(isLive) || state.call !== null || state.isAdmitted;
  // Connected only while waiting for the staff: a phone that just looks at the menu needs nothing
  const { isLive: isConnected } = useLiveUpdates({
    enabled: live && code !== null,
    getTicket: () => getTableTicket({ slug, code: code ?? "" }),
    onEvents: () => void refresh(),
    onResync: () => void refresh(),
  });
  // Once now, and whenever the phone is looked at again: a phone in a pocket doesn't ask
  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    refreshIfVisible();
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => document.removeEventListener("visibilitychange", refreshIfVisible);
  }, [refresh]);

  // Polling only while live (see above). Only sets the pace: a change of pace (connected or
  // not) asks nothing by itself, the connection reloads on connecting anyway.
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(
      () => {
        if (document.visibilityState === "visible") void refresh();
      },
      isConnected ? POLL_LIVE_MS : POLL_OFFLINE_MS,
    );
    return () => clearInterval(timer);
  }, [live, isConnected, refresh]);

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
          lines: lines.map(({ itemId, modifierIds, quantity, note }) => ({ itemId, modifierIds, quantity, note })),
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
  const askForWaiter = (reason: WaiterCallReason) => attempt((table) => callWaiter(table, reason));
  const cancelWaiter = () => attempt(cancelCall);

  return { ...state, refresh, send, join, askForWaiter, cancelWaiter };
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
