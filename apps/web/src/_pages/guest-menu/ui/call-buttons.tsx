import type { GuestCall, WaiterCallReason } from "@repo/shared/ordering";
import { cn } from "@repo/ui/lib/utils";
import { useEffect, useState } from "react";
import type { Outcome } from "../model/use-table-orders";

type CallButtonsProps = {
  // The table's open call, whichever phone made it
  call: GuestCall | null;
  onCall: (reason: WaiterCallReason) => Promise<Outcome>;
  onCancel: () => Promise<Outcome>;
};

const pill =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold outline-offset-3 focus-visible:outline-3 focus-visible:outline-white disabled:opacity-60";

const CALLED: Record<WaiterCallReason, string> = { WAITER: "Garson çağrıldı", BILL: "Hesap istendi" };

// One tap calls: a waiter walking over by mistake costs less than a guest who can't get one.
// "Vazgeç" takes it back.
export function CallButtons({ call, onCall, onCancel }: CallButtonsProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(""), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  async function run(action: () => Promise<Outcome>) {
    setBusy(true);
    setError("");
    const outcome = await action();
    setBusy(false);
    if (!outcome.ok) setError(outcome.message);
  }

  return (
    <div className="relative flex shrink-0 items-center gap-1.5">
      {call ? (
        // Alone in the header, so the restaurant's name keeps its room. Asking for the bill
        // meanwhile goes through the waiter who is on the way (the API still takes it).
        <span className={cn(pill, "bg-black/22 pr-1")}>
          <span className="relative size-2 rounded-full bg-white">
            <span className="absolute inset-0 rounded-full bg-white motion-safe:animate-ping" />
          </span>
          {CALLED[call.reason]}
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(onCancel)}
            className="ml-1 min-h-7 rounded-full bg-white/18 px-2.5 text-[0.8125rem] font-semibold focus-visible:outline-2 focus-visible:outline-white"
          >
            Vazgeç
          </button>
        </span>
      ) : (
        <>
          <button type="button" disabled={busy} onClick={() => void run(() => onCall("WAITER"))} className={cn(pill, "bg-black/22")}>
            <BellIcon />
            Garson
          </button>
          <button type="button" disabled={busy} onClick={() => void run(() => onCall("BILL"))} className={cn(pill, "bg-black/22")}>
            Hesap
          </button>
        </>
      )}
      <p role="status" className={cn("absolute top-full right-0 mt-2 w-max max-w-[70vw] rounded-xl bg-black/60 px-3 py-2 text-sm font-medium", !error && "sr-only")}>
        {error || (call ? CALLED[call.reason] : "")}
      </p>
    </div>
  );
}

const BellIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-4" aria-hidden>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" />
    <path d="M10 21h4" />
  </svg>
);
