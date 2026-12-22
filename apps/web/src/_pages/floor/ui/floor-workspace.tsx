"use client";

import type { Role } from "@repo/shared/auth";
import { canTakePayments } from "@repo/shared/billing";
import { canEditFloor, type FloorTable as Table } from "@repo/shared/floor";
import { Button } from "@repo/ui/components/button";
import { Sheet } from "@repo/ui/components/sheet";
import { useEffect, useState } from "react";
import { useWaiterCallList } from "@/features/waiter-calls";
import { SlidingHighlight, StatCard, StatCards, useSlidingHighlight } from "@/shared/ui";
import { useFloorEditor } from "../model/use-floor-editor";
import { useLiveFloor, type LiveFloorData } from "../model/use-live-floor";
import { EditPlan } from "./edit-plan";
import { FloorTable } from "./floor-table";
import { AreaEditor, TableEditor } from "./table-editor";
import { TableSheet } from "./table-sheet";

type Placed = Table & { x: number; y: number };
const isPlaced = (table: Table): table is Placed => table.x !== null && table.y !== null;

// "Masa 11" after "Masa 10": the next free number among the default names
const nextName = (tables: Table[]) => {
  const numbers = tables.map(({ name }) => /^Masa (\d+)$/.exec(name)?.[1]).filter(Boolean).map(Number);
  return `Masa ${Math.max(0, ...numbers) + 1}`;
};

export function FloorWorkspace({ initial, role }: { initial: LiveFloorData; role: Role }) {
  const { floor, service, statuses, counts, isStale, changeFloor } = useLiveFloor(initial, canTakePayments(role));
  const waiterCalls = useWaiterCallList();
  const callAt = new Map(waiterCalls.calls.map((call) => [call.tableId, call]));
  const editor = useFloorEditor(floor, changeFloor);
  const [editing, setEditing] = useState(false);
  const [editId, setEditId] = useState<string>();
  const [areaId, setAreaId] = useState(floor.areas[0]?.id);
  // A new area is known by its name until the floor comes back with its id
  const [newArea, setNewArea] = useState<string>();
  // The sheet keeps showing its table while it slides out
  const [openId, setOpenId] = useState<string>();
  const [open, setOpen] = useState(false);

  // The chosen area may have been archived elsewhere
  const added = newArea ? floor.areas.find(({ name }) => name === newArea) : undefined;
  const area = added ?? floor.areas.find(({ id }) => id === areaId) ?? floor.areas[0];
  // Once it is there, the new area is held by its id, so renaming it keeps it chosen
  useEffect(() => {
    if (!added) return;
    setAreaId(added.id);
    setNewArea(undefined);
  }, [added]);
  const chooseArea = (id: string) => {
    setNewArea(undefined);
    setAreaId(id);
    setEditId(undefined);
  };
  const inArea = floor.tables.filter((table) => table.areaId === area?.id);
  const placed = inArea.filter(isPlaced);
  const offPlan = floor.tables.filter((table) => !isPlaced(table));
  const selected = floor.tables.find(({ id }) => id === openId);
  const editSelected = floor.tables.find(({ id }) => id === editId);
  // While editing, the tray offers this area's tables off the plan and those with no area
  const tray = offPlan.filter((table) => table.areaId === area?.id || table.areaId === null);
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
          {floor.areas.length > 0 && area && <AreaTabs areas={floor.areas} value={area.id} onChange={chooseArea} counts={floor.tables} />}
          {!editing && <Legend />}
          {isStale && (
            <p role="status" className="text-sm text-attention">
              Bağlantı koptu; plan birkaç saniye geriden gelebilir.
            </p>
          )}
          {canEditFloor(role) && (
            <Button
              variant={editing ? "default" : "outline"}
              className="ml-auto"
              onClick={() => {
                setEditing(!editing);
                setEditId(undefined);
                setOpen(false);
              }}
            >
              {editing ? "Düzenlemeyi bitir" : "Düzenle"}
            </Button>
          )}
        </div>

        {editing ? (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
            {area ? (
              <EditPlan
                areaId={area.id}
                tables={inArea}
                offPlan={tray}
                selectedId={editId}
                onSelect={setEditId}
                onPlace={(id, box, label) => editor.place(id, area.id, box, label)}
              />
            ) : (
              <p className="rounded-xl border bg-muted/40 p-10 text-center text-muted-foreground">Plan, ilk bölümü ekleyince burada açılır.</p>
            )}
            <aside aria-label={editSelected ? editSelected.name : "Bölüm"} className="grid gap-4 rounded-xl border bg-background p-4">
              {editSelected ? (
                <>
                  <Button variant="ghost" size="sm" className="justify-self-start" onClick={() => setEditId(undefined)}>
                    Bölüme dön
                  </Button>
                  <TableEditor key={editSelected.id} table={editSelected} tables={floor.tables} editor={editor} />
                </>
              ) : (
                <AreaEditor key={area?.id} area={area} tableCount={inArea.length} editor={editor} onAdded={setNewArea}>
                  {area && (
                    <Button variant="outline" onClick={() => void editor.addTable(nextName(floor.tables), area.id)}>
                      Masa ekle
                    </Button>
                  )}
                </AreaEditor>
              )}
            </aside>
          </div>
        ) : area ? (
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
                  call={callAt.get(table.id)?.reason}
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
            {canEditFloor(role) && " Düzenle'ye basıp ilk bölümü ekle."}
          </p>
        )}

        {!editing && offPlan.length > 0 && (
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

      <EditorToast editor={editor} />

      <Sheet open={!editing && open && selected !== undefined} onOpenChange={setOpen}>
        {selected && (
          <TableSheet
            table={selected}
            status={statuses.get(selected.id) ?? { kind: "free", waiting: 0 }}
            check={service.checks.find(({ tableId }) => tableId === selected.id)}
            role={role}
            call={callAt.get(selected.id)}
            onResolveCall={waiterCalls.resolve}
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

// What the last edit did, with a way back; or why it could not be saved
function EditorToast({ editor }: { editor: ReturnType<typeof useFloorEditor> }) {
  const { done, error, saving, dismiss } = editor;
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(dismiss, 6000);
    return () => clearTimeout(timer);
  }, [done?.key]); // eslint-disable-line react-hooks/exhaustive-deps -- a new edit restarts the timer
  if (!done && !error) return null;
  return (
    <div
      role={error ? "alert" : "status"}
      className="fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-md items-center gap-3 rounded-xl border bg-background p-3 pl-4 text-sm shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
    >
      <p className={`flex-1 ${error ? "text-destructive" : ""}`}>{error ?? done?.label}</p>
      {!error && saving && <span className="text-xs text-muted-foreground">Kaydediliyor</span>}
      {!error && done?.undo && (
        <Button size="sm" variant="outline" onClick={done.undo}>
          Geri al
        </Button>
      )}
      <Button size="sm" variant="ghost" aria-label="Kapat" onClick={dismiss}>
        ✕
      </Button>
    </div>
  );
}
