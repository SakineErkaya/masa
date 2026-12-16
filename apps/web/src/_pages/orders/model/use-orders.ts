"use client";

import type { StaffOrders } from "@repo/shared/ordering";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { ordersApi } from "../api/orders-api";

// Until live updates over a socket arrive with the kitchen screen
const POLL_MS = 5_000;
// Long enough to read; after that the refreshed list speaks for itself
const ERROR_SHOWN_MS = 8_000;

// The running orders. The server renders the first list, then this page asks again every few
// seconds and after every change.
export function useOrders(initial: StaffOrders) {
  const [data, setData] = useState(initial);
  const [isStale, setIsStale] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  // Goes up when a change starts and when it ends: a poll that overlapped with one may carry
  // the state from before it, so its answer is dropped
  const changes = useRef(0);

  const refresh = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const timer = setInterval(refreshIfVisible, POLL_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refresh]);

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
