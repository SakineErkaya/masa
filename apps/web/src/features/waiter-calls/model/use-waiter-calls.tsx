"use client";

import { canHandleWaiterCalls, type WaiterCall } from "@repo/shared/ordering";
import type { Role } from "@repo/shared/auth";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { coalesce } from "@/shared/lib";
import { staffLive, useLiveUpdates } from "@/shared/realtime";
import { waiterCallsApi } from "../api/waiter-calls-api";

// Live updates bring a call at once; polling is the safety net, tighter while they are down
const POLL_LIVE_MS = 30_000;
const POLL_OFFLINE_MS = 10_000;
const ERROR_SHOWN_MS = 6_000;

type WaiterCalls = {
  // Oldest first: the table that has waited longest
  calls: WaiterCall[];
  resolve: (id: string) => void;
  error: string | undefined;
};

const NONE: WaiterCalls = { calls: [], resolve: () => {}, error: undefined };
const Context = createContext<WaiterCalls>(NONE);

// The open calls for every panel page at once: one list and one connection, whichever page is
// open. Roles that don't answer calls (kitchen) get an empty list and no connection.
export function WaiterCallsProvider({ role, children }: { role: Role; children: ReactNode }) {
  return canHandleWaiterCalls(role) ? <Live>{children}</Live> : children;
}

export const useWaiterCallList = () => useContext(Context);

function Live({ children }: { children: ReactNode }) {
  const [calls, setCalls] = useState<WaiterCall[]>([]);
  const [error, setError] = useState<string>();
  // Calls this screen has just answered: hidden at once, and kept hidden from a list fetched
  // before the answer reached the server
  const answered = useRef(new Set<string>());

  const [refresh] = useState(() =>
    coalesce(async () => {
      try {
        const next = await waiterCallsApi.list();
        setCalls(next.calls.filter((call) => !answered.current.has(call.id)));
      } catch {
        // The last known list stays; the next poll or event tries again
      }
    }),
  );

  const { isLive } = useLiveUpdates({
    enabled: true,
    ...staffLive,
    // Only call events change this list (and a closed table, which closes its call)
    onEvents: (events) => {
      if (events.some((e) => e.type.startsWith("WAITER_CALL") || e.type === "CHECK_CLOSED")) void refresh();
    },
    onResync: () => void refresh(),
  });

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    refreshIfVisible();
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

  // "Gittim": gone from the strip at once; back, with a word, if the server didn't take it
  function resolve(id: string) {
    answered.current.add(id);
    setCalls((list) => list.filter((call) => call.id !== id));
    setError(undefined);
    waiterCallsApi.resolve(id).then(
      () => void refresh(),
      () => {
        answered.current.delete(id);
        setError("Çağrı kapatılamadı. Tekrar deneyin.");
        void refresh();
      },
    );
  }

  return <Context value={{ calls, resolve, error }}>{children}</Context>;
}
