"use client";

import type { StaffOrders } from "@repo/shared/ordering";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { coalesce } from "@/shared/lib";
import { staffLive, useLiveUpdates } from "@/shared/realtime";
import { ordersApi } from "../api/orders-api";

// Live updates bring changes at once; polling is the safety net, tighter while they are down
const POLL_LIVE_MS = 30_000;
const POLL_OFFLINE_MS = 5_000;
// Long enough to read; after that the refreshed list speaks for itself
const ERROR_SHOWN_MS = 8_000;

// The running orders. The server renders the first list; after that every change (here or
// anywhere in the restaurant) brings a fresh one.
export function useOrders(initial: StaffOrders) {
  const [data, setData] = useState(initial);
  const [isStale, setIsStale] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  // Goes up when a change starts and when it ends: a poll that overlapped with one may carry
  // the state from before it, so its answer is dropped
  const changes = useRef(0);

  // One request at a time: a burst of events ends in one list, never an older one on top
  const [refresh] = useState(() =>
    coalesce(async () => {
      const before = changes.current;
      try {
        const next = await ordersApi.list();
        if (before !== changes.current) return;
        setData(next);
        setIsStale(false);
      } catch {
        // Old orders that look current are dangerous here: say that they may be out of date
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

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(undefined), ERROR_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [error]);

  // Runs one change, then shows the list as the server now has it. True when it worked.
  async function run(change: () => Promise<unknown>): Promise<boolean> {
    changes.current++;
    setPending(true);
    setError(undefined);
    let worked = true;
    try {
      await change();
    } catch (e) {
      worked = false;
      // 409s explain themselves ("Sipariş bu arada değişti...")
      setError(e instanceof ApiError && e.status === 409 ? e.message : "İşlem yapılamadı. Tekrar deneyin.");
    }
    changes.current++;
    await refresh();
    setPending(false);
    return worked;
  }

  return { ...data, isStale, pending, error, clearError: () => setError(undefined), run };
}
