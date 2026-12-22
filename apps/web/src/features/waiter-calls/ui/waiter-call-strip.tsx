"use client";

import type { WaiterCall } from "@repo/shared/ordering";
import { Button } from "@repo/ui/components/button";
import { useEffect, useState } from "react";
import { useWaiterCallList } from "../model/use-waiter-calls";

const WANTS: Record<WaiterCall["reason"], string> = { WAITER: "garson çağırıyor", BILL: "hesap istiyor" };

// Under the header of every panel page, only while a table is calling. Oldest first.
export function WaiterCallStrip() {
  const { calls, resolve, error } = useWaiterCallList();
  const now = useMinuteClock(calls.length > 0);
  if (calls.length === 0 && !error) return null;

  return (
    <section
      aria-label="Garson çağrıları"
      className="sticky top-14 z-20 border-b border-attention/30 bg-attention-tint px-3 py-2 sm:px-5 lg:px-10"
    >
      <ul className="flex gap-2 overflow-x-auto">
        {calls.map((call) => (
          <li key={call.id} className="flex shrink-0 items-center gap-3 rounded-lg border border-attention/40 bg-background py-1.5 pr-1.5 pl-3">
            <BellIcon />
            <p className="text-sm">
              <span className="font-semibold">{call.tableName}</span> {WANTS[call.reason]}
              <span className="ml-2 text-muted-foreground tabular-nums">{waited(call.createdAt, now)}</span>
            </p>
            <Button size="sm" onClick={() => resolve(call.id)} aria-label={`${call.tableName}: gittim`}>
              Gittim
            </Button>
          </li>
        ))}
      </ul>
      {/* Announced once per change: a new call, or one answered */}
      <p role="status" className={error ? "mt-1.5 text-sm text-attention" : "sr-only"}>
        {error ?? (calls.length > 0 ? `${calls.length} masa bekliyor` : "")}
      </p>
    </section>
  );
}

// "şimdi", "3 dk": enough to tell who has waited longest
function waited(createdAt: string, now: number) {
  const minutes = Math.floor((now - Date.parse(createdAt)) / 60_000);
  return minutes < 1 ? "şimdi" : `${minutes} dk`;
}

// Ticks while there is something to count
function useMinuteClock(running: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}

const BellIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-4 shrink-0 text-attention" aria-hidden>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" />
    <path d="M10 21h4" />
  </svg>
);
