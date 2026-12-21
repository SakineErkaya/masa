"use client";

import type { ItemStatus, ItemStep, KitchenTickets } from "@repo/shared/ordering";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { stationLabel } from "@/entities/menu";
import { ApiError } from "@/shared/api";
import { coalesce } from "@/shared/lib";
import { staffLive, useLiveUpdates } from "@/shared/realtime";
import { kitchenApi } from "../api/kitchen-api";
import { lastFinished, type Screen, type ScreenTicket } from "./screen";

const POLL_LIVE_MS = 30_000;
const POLL_OFFLINE_MS = 5_000;
// Waiting times move on without a request
const CLOCK_TICK_MS = 15_000;
// Served can't be taken back, so the pass waits this long before saying it; "Geri al" cancels
export const UNDO_MS = 6_000;

export type Toast = { id: number; text: string; undo?: () => void };

export function useKitchen(initial: KitchenTickets) {
  const [data, setData] = useState(initial);
  const [isStale, setIsStale] = useState(false);
  const [error, setError] = useState<string>();
  const [toast, setToast] = useState<Toast>();
  // What this screen already shows while the request is on its way: the cook sees the tap at once
  const [overrides, setOverrides] = useState<ReadonlyMap<string, ItemStatus>>(new Map());
  // The server's clock; starts at the time it rendered the page, so both renders agree
  const [nowMs, setNowMs] = useState(() => Date.parse(initial.now));
  const offset = useRef(0);
  const changes = useRef(0);
  const delayed = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; send: () => void }>());

  const [refresh] = useState(() =>
    coalesce(async () => {
      const before = changes.current;
      try {
        const next = await kitchenApi.list();
        if (before !== changes.current) return;
        offset.current = Date.parse(next.now) - Date.now();
        setData(next);
        setIsStale(false);
      } catch {
        setIsStale(true);
      }
    }),
  );

  const { isLive } = useLiveUpdates({
    enabled: true,
    ...staffLive,
    onEvents: () => void refresh(),
    onResync: () => void refresh(),
  });

  useEffect(() => {
    offset.current = Date.parse(initial.now) - Date.now();
    const tick = () => setNowMs(Date.now() + offset.current);
    tick();
    const timer = setInterval(tick, CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, [initial.now]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(refreshIfVisible, isLive ? POLL_LIVE_MS : POLL_OFFLINE_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refresh, isLive]);

  // Leaving the page doesn't lose a pass bump that was still waiting for its undo time
  useEffect(() => {
    const pending = delayed.current;
    return () => {
      for (const { timer, send } of pending.values()) {
        clearTimeout(timer);
        send();
      }
    };
  }, []);

  const show = (patch: ReadonlyMap<string, ItemStatus> | null, ids: readonly string[]) =>
    setOverrides((current) => {
      const next = new Map(current);
      for (const id of ids) {
        const status = patch?.get(id);
        if (status) next.set(id, status);
        else next.delete(id);
      }
      return next;
    });

  // Shows the change at once, sends it, then shows the list as the server has it
  async function change(itemIds: string[], status: ItemStep, from?: ItemStatus) {
    show(new Map(itemIds.map((id) => [id, status])), itemIds);
    changes.current++;
    setError(undefined);
    try {
      await kitchenApi.setItemStatus(itemIds, status, from);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? e.message : "Kaydedilemedi. Tekrar deneyin.");
    }
    changes.current++;
    await refresh();
    show(null, itemIds);
  }

  const say = (text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo });
  // Stable, so the screen's timer that hides the toast isn't restarted by every render
  const dismissToast = useCallback(() => setToast(undefined), []);

  const tickets = useMemo(
    () =>
      overrides.size === 0
        ? data.tickets
        : data.tickets.map((ticket) => ({
            ...ticket,
            items: ticket.items.map((item) => ({ ...item, status: overrides.get(item.id) ?? item.status })),
          })),
    [data.tickets, overrides],
  );

  // Tap a line: ready, or back if it was ready
  function toggleItem(itemId: string, isDone: boolean) {
    void (isDone ? change([itemId], "FIRED", "READY") : change([itemId], "READY"));
  }

  function bump(ticket: ScreenTicket, screen: Screen) {
    const ids = ticket.bumpIds;
    if (ids.length === 0) return;
    if (screen !== "PASS") {
      void change(ids, "READY");
      say(`${ticket.tableName}: ${stationLabel[screen]} hazır`, () => void change(ids, "FIRED", "READY"));
      return;
    }
    show(new Map(ids.map((id) => [id, "SERVED"])), ids);
    const send = () => {
      delayed.current.delete(ticket.orderId);
      void change(ids, "SERVED");
    };
    delayed.current.set(ticket.orderId, { timer: setTimeout(send, UNDO_MS), send });
    say(`${ticket.tableName} servise çıktı`, () => {
      const pending = delayed.current.get(ticket.orderId);
      if (pending) clearTimeout(pending.timer);
      delayed.current.delete(ticket.orderId);
      show(null, ids);
    });
  }

  const recallable = (screen: Screen) => (screen === "PASS" ? null : lastFinished(tickets, screen));

  function recall(screen: Screen) {
    const last = recallable(screen);
    if (!last) return;
    void change(last.itemIds, "FIRED", "READY");
    say(`${last.tableName} geri getirildi`);
  }

  return {
    tickets,
    nowMs,
    isLive,
    isStale,
    error,
    toast,
    dismissToast,
    toggleItem,
    bump,
    recallable,
    recall,
  };
}
