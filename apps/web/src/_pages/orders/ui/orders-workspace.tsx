"use client";

import type { Role } from "@repo/shared/auth";
import type { Tables } from "@repo/shared/floor";
import { formatKurus } from "@repo/shared/money";
import { canCloseChecks, canDecideOrders, type StaffOrder, type StaffOrders } from "@repo/shared/ordering";
import { Button } from "@repo/ui/components/button";
import { Sheet } from "@repo/ui/components/sheet";
import { useEffect, useState } from "react";
import { ChoiceGroup, DataTable, PageHeader, StatCard, StatCards, type Column } from "@/shared/ui";
import { ordersApi } from "../api/orders-api";
import { countIn, filterOrders, formatMinutes, itemSummary, minutesBetween, type StateFilter } from "../model/order-list";
import { nextOrderStep, stateLabel, type Step } from "../model/order-steps";
import { useOrders } from "../model/use-orders";
import { OrderPanel } from "./order-panel";
import { StateBadge } from "./state-badge";
import { TablesPanel } from "./tables-panel";

const filterOptions: { value: StateFilter; label: string }[] = [
  { value: "open", label: "Bekleyen işler" },
  { value: "WAITING", label: stateLabel.WAITING },
  { value: "RECEIVED", label: stateLabel.RECEIVED },
  { value: "PREPARING", label: stateLabel.PREPARING },
  { value: "READY", label: stateLabel.READY },
  { value: "SERVED", label: stateLabel.SERVED },
  { value: "all", label: "Tümü" },
];

type Surface = { kind: "order"; id: string } | { kind: "tables" };

export function OrdersWorkspace({ initial, tables, role }: { initial: StaffOrders; tables: Tables["tables"]; role: Role }) {
  const { now, orders, checks, isStale, pending, error, clearError, run } = useOrders(initial);
  const [filter, setFilter] = useState<StateFilter>("open");
  const [search, setSearch] = useState("");
  // The target stays after closing, so the panel keeps its content while it slides away
  const [surface, setSurface] = useState<Surface>();
  const [open, setOpen] = useState(false);

  const rows = filterOrders(orders, filter, search);
  const openOrder = surface?.kind === "order" ? orders.find(({ id }) => id === surface.id) : undefined;
  const waiting = countIn(orders, "WAITING");
  const cooking = countIn(orders, "RECEIVED", "PREPARING");
  const ready = countIn(orders, "READY");

  // Seen from another browser tab too
  useEffect(() => {
    const title = document.title.replace(/^\(\d+\) /, "");
    document.title = waiting > 0 ? `(${waiting}) ${title}` : title;
  }, [waiting]);

  function show(next: Surface) {
    clearError();
    setSurface(next);
    setOpen(true);
  }
  const toggle = (value: StateFilter) => setFilter((current) => (current === value ? "open" : value));
  const takeStep = (order: StaffOrder, step: Step) =>
    run(() => (step.kind === "accept" ? ordersApi.accept(order.id) : ordersApi.setItemStatus(step.itemIds, step.to)));
  async function reject(order: StaffOrder) {
    // A rejected order leaves the list, so there is nothing left to show
    if (await run(() => ordersApi.reject(order.id))) setOpen(false);
  }

  const columns: [Column<StaffOrder>, ...Column<StaffOrder>[]] = [
    {
      id: "table",
      header: "Masa",
      cell: (order) => (
        <span className="grid gap-0.5">
          <span className="text-base font-semibold whitespace-nowrap">{order.tableName}</span>
          <span className="text-muted-foreground lg:hidden">{itemSummary(order)}</span>
        </span>
      ),
      sortValue: (order) => order.tableName,
    },
    {
      id: "items",
      header: "Ürünler",
      cell: (order) => <span className="block max-w-100 truncate">{itemSummary(order)}</span>,
      hideBelow: "lg",
    },
    {
      id: "waiting",
      header: "Bekleme",
      cell: (order) => <span className="tabular-nums">{formatMinutes(minutesBetween(order.createdAt, now))}</span>,
      sortValue: (order) => minutesBetween(order.createdAt, now),
      hideBelow: "md",
    },
    {
      id: "total",
      header: "Tutar",
      cell: (order) => <span className="tabular-nums">{formatKurus(order.totalKurus)}</span>,
      sortValue: (order) => order.totalKurus,
      align: "right",
      hideBelow: "lg",
    },
    { id: "state", header: "Durum", cell: (order) => <StateBadge state={order.state} />, hideBelow: "md" },
    {
      id: "step",
      header: "Sıradaki iş",
      align: "right",
      cell: (order) => {
        const step = nextOrderStep(order, role);
        return (
          <span className="inline-grid justify-items-end gap-1.5">
            <span className="md:hidden">
              <StateBadge state={order.state} />
            </span>
            {step && (
              <Button
                variant={step.kind === "accept" ? "default" : "outline"}
                disabled={pending}
                aria-label={`${order.tableName}: ${step.label}`}
                onClick={() => takeStep(order, step)}
              >
                {step.label}
              </Button>
            )}
          </span>
        );
      },
    },
  ];

  return (
    <main className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Siparişler"
        description="Açık masaların siparişleri, en uzun bekleyen en üstte."
        tips={
          canDecideOrders(role)
            ? [
                "Masanın ilk siparişini onayla: masa açılır, sonrakiler onay beklemez.",
                "Bir siparişe dokun: ürünleri tek tek ilerlet.",
              ]
            : ["Sıradaki iş düğmesiyle siparişi ilerlet.", "Bir siparişe dokun: ürünleri tek tek ilerlet."]
        }
        actions={
          <Button size="lg" variant="outline" className="px-4" onClick={() => show({ kind: "tables" })}>
            Masalar
          </Button>
        }
      />

      <StatCards label="Özet">
        <StatCard
          order={0}
          label="Onay bekleyen"
          value={String(waiting)}
          hint="Yeni masalar"
          active={filter === "WAITING"}
          onClick={() => toggle("WAITING")}
        />
        <StatCard order={1} label="Mutfakta" value={String(cooking)} hint="Yeni ve hazırlanan" />
        <StatCard
          order={2}
          label="Servise hazır"
          value={String(ready)}
          hint="Masaya götürülecek"
          active={filter === "READY"}
          onClick={() => toggle("READY")}
        />
        <StatCard order={3} label="Açık masa" value={`${checks.length} / ${tables.length}`} hint="Adisyonu açık" />
      </StatCards>

      <p role="status" className="sr-only">
        {waiting > 0 ? `${waiting} sipariş onay bekliyor` : ""}
      </p>
      {(isStale || (error && !open)) && (
        <p role="alert" className="rounded-lg border border-destructive px-4 py-3 text-sm font-medium text-destructive">
          {error ?? "Bağlantı yok, liste güncel olmayabilir. Yeniden deneniyor."}
        </p>
      )}

      <DataTable
        label="Siparişler"
        rows={rows}
        columns={columns}
        rowKey={(order) => order.id}
        onOpenRow={(order) => show({ kind: "order", id: order.id })}
        openKey={open ? openOrder?.id : undefined}
        empty={
          search || filter !== "open" ? "Bu arama ve filtreye uyan sipariş yok." : "Bekleyen iş yok. Yeni siparişler burada görünür."
        }
        search={{ value: search, onChange: setSearch, placeholder: "Masa veya ürün ara" }}
        filters={{
          activeCount: filter === "open" ? 0 : 1,
          onClear: () => setFilter("open"),
          content: <ChoiceGroup legend="Durum" options={filterOptions} value={filter} onChange={setFilter} />,
        }}
      />

      {/* A colleague may reject the order on screen; then there is nothing left to show */}
      <Sheet open={open && (surface?.kind === "tables" || openOrder !== undefined)} onOpenChange={setOpen}>
        {openOrder && (
          <OrderPanel
            key={openOrder.id}
            order={openOrder}
            now={now}
            role={role}
            pending={pending}
            error={error}
            onStep={takeStep}
            onReject={reject}
          />
        )}
        {surface?.kind === "tables" && (
          <TablesPanel
            tables={tables}
            checks={checks}
            now={now}
            canOpen={canDecideOrders(role)}
            canClose={canCloseChecks(role)}
            pending={pending}
            error={error}
            onOpen={(tableId) => run(() => ordersApi.openCheck(tableId))}
            onClose={(checkId) => run(() => ordersApi.closeCheck(checkId))}
          />
        )}
      </Sheet>
    </main>
  );
}
