"use client";

import type { Bill, Bills, RecordPaymentInput } from "@repo/shared/billing";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/shared/api";
import { coalesce, randomUUID } from "@/shared/lib";
import { staffLive, useLiveUpdates } from "@/shared/realtime";
import { billingApi } from "../api/billing-api";
import { billChange, type BillChange } from "./bill-change";

// Live updates bring changes at once; polling is the safety net, tighter while they are down
const POLL_LIVE_MS = 30_000;
const POLL_OFFLINE_MS = 5_000;
const ERROR_SHOWN_MS = 8_000;

// The open tables and the bill on screen. The server renders the first ones; after that every
// change anywhere in the restaurant brings fresh ones.
export function useBilling(initial: { bills: Bills["bills"]; bill: Bill | null }) {
  const [bills, setBills] = useState(initial.bills);
  const [bill, setBill] = useState(initial.bill);
  const [isStale, setIsStale] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [change, setChange] = useState<BillChange | null>(null);
  // The bill the screen shows, for callbacks that outlive a render. Set together with the
  // state, not after the next render: a refresh already running must see a table switch.
  const shown = useRef(bill);
  const show = (next: Bill | null) => {
    shown.current = next;
    setBill(next);
  };
  // Goes up when an action starts and ends: a refresh that overlapped one is dropped
  const actions = useRef(0);
  // One key per payment the cashier means to make, kept only while its answer is unknown
  const paymentKey = useRef<{ fingerprint: string; key: string } | null>(null);

  const [refresh] = useState(() =>
    coalesce(async () => {
      const before = actions.current;
      const current = shown.current;
      try {
        const [list, next] = await Promise.all([
          billingApi.list(),
          current ? billingApi.bill(current.checkId).catch(closedElsewhere) : Promise.resolve(null),
        ]);
        // An action, or another table picked, while this was on its way: its answer is old
        if (before !== actions.current || shown.current?.checkId !== current?.checkId) return;
        setBills(list.bills);
        if (current) {
          // Closed from another screen: show the next open table
          const fresh = next ?? (await firstBill(list.bills));
          if (shown.current?.checkId !== current.checkId) return;
          show(fresh);
          if (fresh && next) setChange((seen) => billChange(current, fresh) ?? seen);
        }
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

  // One action at a time; afterwards the screen shows what the server now has
  async function act<T>(action: () => Promise<T>): Promise<T | undefined> {
    actions.current++;
    setPending(true);
    setError(undefined);
    try {
      return await action();
    } catch (e) {
      // 409s explain themselves ("Hesap bu arada değişti..."); a changed bill is then reloaded
      setError(e instanceof ApiError && e.status < 500 ? e.message : "İşlem yapılamadı. Tekrar deneyin.");
      return undefined;
    } finally {
      actions.current++;
      setPending(false);
      void refresh();
    }
  }

  async function select(checkId: string) {
    setChange(null);
    await act(async () => show(await billingApi.bill(checkId)));
  }

  // The payment, or undefined if it was refused or never answered
  async function pay(body: RecordPaymentInput) {
    const current = shown.current;
    if (!current) return undefined;
    const fingerprint = `${current.checkId}|${JSON.stringify(body)}`;
    if (paymentKey.current?.fingerprint !== fingerprint) paymentKey.current = { fingerprint, key: randomUUID() };
    const { key } = paymentKey.current;
    return act(async () => {
      try {
        const result = await billingApi.pay(current.checkId, key, body);
        show(result.bill);
        paymentKey.current = null;
        return result;
      } catch (e) {
        // The server answered: whatever it said, a new attempt is a new payment
        if (e instanceof ApiError) paymentKey.current = null;
        throw e;
      }
    });
  }

  async function undo(paymentId: string) {
    const next = await act(async () => {
      const after = await billingApi.undo(paymentId);
      show(after);
      return after;
    });
    return next !== undefined;
  }

  async function close() {
    const current = shown.current;
    if (!current) return;
    await act(async () => {
      await billingApi.close(current.checkId);
      // The next open table, before the refresh that follows looks for the closed one
      const { bills: left } = await billingApi.list();
      setBills(left);
      show(await firstBill(left));
    });
  }

  return {
    bills,
    bill,
    isStale,
    pending,
    error,
    change,
    dismissChange: () => setChange(null),
    select,
    pay,
    undo,
    close,
  };
}

// A bill that is gone (closed meanwhile) is no error: there is just nothing to show
function closedElsewhere(e: unknown): null {
  if (e instanceof ApiError && e.status === 404) return null;
  throw e;
}

async function firstBill(bills: Bills["bills"]): Promise<Bill | null> {
  const first = bills[0];
  return first ? billingApi.bill(first.checkId).catch(closedElsewhere) : null;
}
