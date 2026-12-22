"use client";

import type { Role } from "@repo/shared/auth";
import { canTakePayments } from "@repo/shared/billing";
import { canEditFloor, type FloorTable as Table } from "@repo/shared/floor";
import { Sheet } from "@repo/ui/components/sheet";
import { useState } from "react";
import { SlidingHighlight, StatCard, StatCards, useSlidingHighlight } from "@/shared/ui";
import { useLiveFloor, type LiveFloorData } from "../model/use-live-floor";
import { FloorTable } from "./floor-table";
import { TableSheet } from "./table-sheet";

type Placed = Table & { x: number; y: number };
const isPlaced = (table: Table): table is Placed => table.x !== null && table.y !== null;

export function FloorWorkspace({ initial, role }: { initial: LiveFloorData; role: Role }) {
  const { floor, service, statuses, counts, isStale } = useLiveFloor(initial, canTakePayments(role));
  const [areaId, setAreaId] = useState(floor.areas[0]?.id);
  // The sheet keeps showing its table while it slides out
  const [openId, setOpenId] = useState<string>();
  const [open, setOpen] = useState(false);

  // The chosen area may have been archived elsewhere
  const area = floor.areas.find(({ id }) => id === areaId) ?? floor.areas[0];
  const inArea = floor.tables.filter((table) => table.areaId === area?.id);
  const placed = inArea.filter(isPlaced);
  const offPlan = floor.tables.filter((table) => !isPlaced(table));
  const selected = floor.tables.find(({ id }) => id === openId);
  const select = (id: string) => {
    setOpenId(id);
    setOpen(true);
  };

  return (
    <>
      <StatCards label="Salon özeti">
        <StatCard order={0} label="Dolu masa" value={`${counts.taken} / ${floor.tables.length}`} hint="Açık hesabı ya da bekleyen siparişi olan" />
        <StatCard order={1} label="Boş masa" value={String(counts.free)} hint={`${counts.seatsFree} kişilik yer`} />
        {counts.waiting > 0 ? (
          <StatCard order={2} label="Onay bekleyen" value={String(counts.waiting)} hint="Siparişlerde onayla" href="/dashboard/orders" />
        ) : (
          <StatCard order={2} label="Onay bekleyen" value="0" hint="Bekleyen sipariş yok" />
        )}
        <StatCard order={3} label="Bölüm" value={String(floor.areas.length)} hint={floor.areas.map(({ name }) => name).join(", ") || "Henüz yok"} />
      </StatCards>

      <section aria-label="Salon planı" className="grid gap-3">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          {floor.areas.length > 0 && area && <AreaTabs areas={floor.areas} value={area.id} onChange={setAreaId} counts={floor.tables} />}
          <Legend />
          {isStale && (
            <p role="status" className="text-sm text-attention">
              Bağlantı koptu; plan birkaç saniye geriden gelebilir.
            </p>
          )}
        </div>

        {area ? (
          <div className="rounded-xl border bg-muted/40 p-3 sm:p-5">
            {/* A grid of 24 × 16 square cells; tables sit on it in whole cells */}
            <div
              className="@container relative mx-auto aspect-[24/16] w-full max-w-[min(100%,calc((100dvh-12rem)*1.5))] rounded-lg border bg-background"
              aria-label={`${area.name} planı`}
            >
              {placed.map((table) => (
                <FloorTable
                  key={table.id}
                  table={table}
                  status={statuses.get(table.id) ?? { kind: "free", waiting: 0 }}
                  selected={open && openId === table.id}
                  onSelect={() => select(table.id)}
                />
              ))}
              {placed.length === 0 && (
                <p className="absolute inset-0 grid place-content-center p-6 text-center text-muted-foreground">
                  Bu bölümün planında henüz masa yok.
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="rounded-xl border bg-muted/40 p-10 text-center text-muted-foreground">
            Salon planı henüz kurulmadı.
            {canEditFloor(role) && " Bölüm ve masa eklemek yakında bu sayfada."}
          </p>
        )}

        {offPlan.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-muted-foreground">Planda olmayan masalar</span>
            {offPlan.map((table) => (
              <button
                key={table.id}
                type="button"
                onClick={() => select(table.id)}
                className="rounded-lg border bg-background px-3 py-1.5 font-medium hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {table.name}
              </button>
            ))}
          </div>
        )}
      </section>

      <Sheet open={open && selected !== undefined} onOpenChange={setOpen}>
        {selected && (
          <TableSheet
            table={selected}
            status={statuses.get(selected.id) ?? { kind: "free", waiting: 0 }}
            check={service.checks.find(({ tableId }) => tableId === selected.id)}
            role={role}
          />
        )}
      </Sheet>
    </>
  );
}

function AreaTabs({
  areas,
  value,
  onChange,
  counts,
}: {
  areas: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
  counts: Table[];
}) {
  const { containerRef, box } = useSlidingHighlight<HTMLDivElement>(value);
  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label="Bölümler"
      data-sliding={box && ""}
      className="group/options relative isolate flex w-fit flex-wrap rounded-lg border bg-background p-0.5"
    >
      <SlidingHighlight box={box} className="rounded-md" />
      {areas.map((area) => {
        const current = area.id === value;
        return (
          <button
            key={area.id}
            type="button"
            role="tab"
            aria-selected={current}
            data-current={current ? "" : undefined}
            onClick={() => onChange(area.id)}
            className="flex items-baseline gap-2 rounded-md px-3 py-1 text-sm font-medium text-muted-foreground not-data-current:hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-current:text-primary-foreground data-current:not-group-data-sliding/options:bg-primary motion-safe:transition-colors motion-safe:duration-300"
          >
            {area.name}
            <span className="text-xs opacity-70 tabular-nums">{counts.filter(({ areaId }) => areaId === area.id).length}</span>
          </button>
        );
      })}
    </div>
  );
}

function Legend() {
  const items = [
    ["Boş", "border-muted-foreground bg-background"],
    ["Dolu", "border-primary bg-primary/10"],
    ["Onay bekliyor", "border-attention bg-attention-tint"],
    ["Ödendi", "border-paid bg-paid-tint"],
  ] as const;
  return (
    <ul aria-label="Renkler" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {items.map(([label, color]) => (
        <li key={label} className="flex items-center gap-1.5">
          <i aria-hidden className={`size-3.5 rounded border-[1.5px] ${color}`} />
          {label}
        </li>
      ))}
    </ul>
  );
}
