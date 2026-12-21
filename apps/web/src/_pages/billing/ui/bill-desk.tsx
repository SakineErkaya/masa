"use client";

import type { Bill, PaymentMethod, PaymentResult, RecordPaymentInput } from "@repo/shared/billing";
import { formatKurus } from "@repo/shared/money";
import { useEffect, useMemo, useState } from "react";
import { paidFor, type BillChange } from "../model/bill-change";
import { draftPayment, startSplit, type Draft, type SplitPlan } from "../model/payment";
import { partLabel, portionsOf, type LocalSplits, type Portion } from "../model/portions";
import { BillLines } from "./bill-lines";
import { CashStep } from "./cash-step";
import { ChangeNotice, PaymentToast } from "./notices";
import { PaidScreen } from "./paid-screen";
import { PayPanel } from "./pay-panel";

// How long "Geri al" stays after a payment
const TOAST_MS = 6_000;

type Toast = { paymentId: string; method: PaymentMethod; amountKurus: number; changeKurus: number | null; wasShare: boolean };

// One table at the cash desk. Drawn with key={checkId}: another table starts with a clean slate.
export function BillDesk({
  bill,
  pending,
  change,
  onDismissChange,
  onPay,
  onUndo,
  onClose,
}: {
  bill: Bill;
  pending: boolean;
  change: BillChange | null;
  onDismissChange: () => void;
  onPay: (body: RecordPaymentInput) => Promise<PaymentResult | undefined>;
  onUndo: (paymentId: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [splits, setSplits] = useState<LocalSplits>({});
  const [sharing, setSharing] = useState<string | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [plan, setPlan] = useState<SplitPlan | null>(null);
  const [step, setStep] = useState<"pick" | "cash">("pick");
  const [tendered, setTendered] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  // Lines on the bill when it was opened here; the ones after that arrived while the cashier looked
  const [firstIds] = useState(() => new Set(bill.lines.map((line) => line.id)));
  const freshIds = useMemo(
    () => new Set(bill.lines.filter((line) => !firstIds.has(line.id)).map((line) => line.id)),
    [bill.lines, firstIds],
  );

  const portions = useMemo(() => new Map(bill.lines.map((line) => [line.id, portionsOf(line, splits)])), [bill.lines, splits]);
  // Only squares that are still open count: a colleague may have paid one meanwhile
  const pickedPortions = useMemo(
    () => [...portions.values()].flat().filter((p) => !p.paid && picked.has(p.id)),
    [portions, picked],
  );
  const draft = draftPayment({ remainingKurus: bill.remainingKurus, picked: pickedPortions, typed, plan });

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // Picking items, typing an amount and an equal split exclude each other
  function choose(next: { picked?: ReadonlySet<string>; typed?: string | null; plan?: SplitPlan | null }) {
    setPicked(next.picked ?? new Set());
    setTyped(next.typed ?? null);
    setPlan(next.plan ?? null);
    setSharing(null);
  }

  function toggleLine(lineId: string) {
    const open = (portions.get(lineId) ?? []).filter((p) => !p.paid);
    const all = open.every((p) => picked.has(p.id));
    const next = new Set(picked);
    for (const p of open) {
      if (all) next.delete(p.id);
      else next.add(p.id);
    }
    choose({ picked: next });
  }

  function togglePortion(id: string) {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    choose({ picked: next });
  }

  // One whole portion becomes `parts` parts on the line; this guest takes the first of them
  function share(lineId: string, parts: number) {
    const line = bill.lines.find((l) => l.id === lineId);
    if (!line) return;
    const nextSplits = { ...splits, [lineId]: [...(splits[lineId] ?? []), parts] };
    const before = new Set((portions.get(lineId) ?? []).map((p) => p.id));
    const after = portionsOf(line, nextSplits);
    const next = new Set([...picked].filter((id) => after.some((p) => p.id === id)));
    const first = after.find((p) => p.parts === parts && !p.paid && !before.has(p.id));
    if (first) next.add(first.id);
    setSplits(nextSplits);
    choose({ picked: next });
  }

  async function take(method: PaymentMethod, tenderedKurus?: number) {
    const body: RecordPaymentInput = {
      version: bill.version,
      method,
      amountKurus: draft.amountKurus,
      allocations: draft.kind === "items" ? draft.allocations : [],
      ...(tenderedKurus !== undefined ? { tenderedKurus } : {}),
    };
    const result = await onPay(body);
    // Refused (the bill changed): the choice stays, the bill on screen is the new one
    if (!result) return;
    setToast({
      paymentId: result.paymentId,
      method,
      amountKurus: draft.amountKurus,
      changeKurus: result.changeKurus,
      wasShare: draft.kind === "share",
    });
    setSplits({});
    setStep("pick");
    setTendered("");
    choose({ plan: draft.kind === "share" ? { ...draft.plan, done: draft.plan.done + 1 } : null });
  }

  async function undo(paymentId: string, wasShare: boolean) {
    setToast(null);
    if ((await onUndo(paymentId)) && wasShare && plan) setPlan({ ...plan, done: Math.max(0, plan.done - 1) });
  }

  const standing = bill.payments.filter((p) => p.voidedAt === null);
  const isPaid = bill.remainingKurus <= 0;

  return (
    <div className="grid min-h-0 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_21rem]">
      <section aria-label={`${bill.tableName} hesabı`} className="min-w-0">
        <BillHead bill={bill} />
        <BillLines
          lines={bill.lines}
          portions={portions}
          picked={picked}
          sharing={sharing}
          canPay={!isPaid}
          freshIds={freshIds}
          onToggleLine={toggleLine}
          onTogglePortion={togglePortion}
          onSharing={setSharing}
          onShare={share}
        />
        <Payments bill={bill} />
        <p className="mt-4 text-sm text-muted-foreground">
          {bill.vat.map((v) => `İçindeki KDV %${v.rate}: ${formatKurus(v.vatKurus)}`).join(" · ")}
        </p>
        {change && <ChangeNotice change={change} onDismiss={onDismissChange} />}
      </section>

      <aside
        aria-label="Bu ödeme"
        className="relative flex flex-col gap-3.5 lg:sticky lg:top-20 lg:max-h-[calc(100svh-6rem)] lg:min-h-[34rem] lg:self-start lg:overflow-y-auto lg:border-l lg:pl-6"
      >
        {isPaid ? (
          <PaidScreen
            tableName={bill.tableName}
            payments={standing.length}
            totalKurus={bill.totalKurus}
            overpaidKurus={-bill.remainingKurus}
            pending={pending}
            onUndoLast={() => {
              const last = standing.at(-1);
              if (last) void undo(last.id, false);
            }}
            onClose={onClose}
          />
        ) : step === "cash" ? (
          <CashStep
            amountKurus={draft.amountKurus}
            tendered={tendered}
            pending={pending}
            onTendered={setTendered}
            onBack={() => setStep("pick")}
            onTake={(handed) => void take("CASH", handed)}
          />
        ) : (
          <PayPanel
            draft={draft}
            remainingKurus={bill.remainingKurus}
            picked={pickedRows(draft, pickedPortions, bill)}
            typed={typed}
            pending={pending}
            onClearPicked={() => choose({})}
            onAll={() => choose({})}
            onSplit={(people) => choose({ plan: startSplit(bill.remainingKurus, people) })}
            onType={() => choose({ typed: "" })}
            onTyped={(value) => setTyped(value)}
            onCash={() => {
              setTendered("");
              setStep("cash");
            }}
            onCard={() => void take("CARD")}
          />
        )}
        {toast && (
          <PaymentToast
            method={toast.method}
            amountKurus={toast.amountKurus}
            changeKurus={toast.changeKurus}
            pending={pending}
            onUndo={() => void undo(toast.paymentId, toast.wasShare)}
          />
        )}
      </aside>
    </div>
  );
}

// "2 Ayran 90,00 ₺", "½ Köfte 147,50 ₺": the picked squares, grouped for the panel
function pickedRows(draft: Draft, picked: readonly Portion[], bill: Bill) {
  if (draft.kind !== "items") return [];
  const rows = new Map<string, { label: string; amountKurus: number; count: number; part: string; name: string }>();
  for (const p of picked) {
    const name = bill.lines.find((line) => line.id === p.lineId)?.name ?? "";
    const part = p.parts > 1 ? partLabel(p.parts) : "";
    const key = `${p.lineId}|${p.parts}`;
    const row = rows.get(key) ?? { label: "", amountKurus: 0, count: 0, part, name };
    row.amountKurus += p.amountKurus;
    row.count += 1;
    rows.set(key, row);
  }
  return [...rows.entries()].map(([key, row]) => ({
    key,
    label: `${row.part ? `${row.count > 1 ? `${row.count} × ` : ""}${row.part} ` : row.count > 1 ? `${row.count} ` : ""}${row.name}`,
    amountKurus: row.amountKurus,
  }));
}

function BillHead({ bill }: { bill: Bill }) {
  const paidShare = bill.totalKurus > 0 ? Math.min(100, (bill.paidKurus / bill.totalKurus) * 100) : 0;
  return (
    <header className="grid gap-x-6 gap-y-3.5 pb-3.5 sm:grid-cols-[1fr_auto] sm:items-end">
      <h2 className="text-2xl font-semibold">{bill.tableName}</h2>
      <dl className="flex gap-6">
        <Sum label="Toplam" kurus={bill.totalKurus} />
        <Sum label="Ödenen" kurus={bill.paidKurus} className="text-paid" />
        <Sum label="Kalan" kurus={bill.remainingKurus} className="text-2xl leading-none xl:text-[1.75rem]" />
      </dl>
      <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted sm:col-span-2">
        <span
          className="block h-full rounded-full bg-paid motion-safe:transition-[width] motion-safe:duration-500"
          style={{ width: `${paidShare}%` }}
        />
      </span>
    </header>
  );
}

function Sum({ label, kurus, className = "" }: { label: string; kurus: number; className?: string }) {
  return (
    <div className="grid sm:justify-items-end">
      <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
      <dd className={`text-lg font-semibold tabular-nums ${className}`}>{formatKurus(kurus)}</dd>
    </div>
  );
}

// Every payment of this table, undone ones struck through: what happened stays visible
function Payments({ bill }: { bill: Bill }) {
  if (bill.payments.length === 0) return null;
  let count = 0;
  return (
    <div className="mt-6 grid gap-0.5">
      <h3 className="mb-1.5 text-sm font-semibold text-muted-foreground">Ödemeler</h3>
      {bill.payments.map((payment) => {
        const undone = payment.voidedAt !== null;
        const number = undone ? null : ++count;
        const what = paidFor(payment, bill.lines) ?? "tutar olarak";
        return (
          <div
            key={payment.id}
            className={`grid grid-cols-[4rem_1fr_auto] items-center gap-3 border-b border-dashed py-2 ${undone ? "text-muted-foreground" : ""}`}
          >
            <span
              className={`justify-self-start rounded-full px-2.5 py-0.5 text-xs font-semibold ${payment.method === "CASH" ? "bg-pay-cash-tint text-pay-cash" : "bg-pay-card-tint text-pay-card"}`}
            >
              {payment.method === "CASH" ? "Nakit" : "Kart"}
            </span>
            <span className="text-sm text-muted-foreground">
              {undone ? "Geri alındı" : `${number}. ödeme`} · {what}
            </span>
            <span className={`font-semibold tabular-nums ${undone ? "line-through" : ""}`}>{formatKurus(payment.amountKurus)}</span>
          </div>
        );
      })}
    </div>
  );
}
