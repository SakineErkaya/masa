"use client";

import { GRID_COLUMNS, GRID_ROWS, type FloorTable as Table } from "@repo/shared/floor";
import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { boxAround, clampToGrid, fits, isPlaced, nearestFit, type Box } from "../model/placement";
import { FloorTable } from "./floor-table";

type Drag = { id: string; mode: "move" | "resize"; box: Box; ok: boolean };
type Gesture = { id: string; mode: Drag["mode"]; from: { x: number; y: number }; grab: { dx: number; dy: number }; origin: Box; moved: boolean };

const percent = (box: Box) => ({
  left: `${(box.x / GRID_COLUMNS) * 100}%`,
  top: `${(box.y / GRID_ROWS) * 100}%`,
  width: `${(box.w / GRID_COLUMNS) * 100}%`,
  height: `${(box.h / GRID_ROWS) * 100}%`,
});
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// The plan while editing. A mouse or pen drags tables and their corner handle; a finger taps a
// table, then the place it should go (dragging with a finger would fight with scrolling).
// Arrow keys move the focused table one cell.
export function EditPlan({
  areaId,
  tables,
  offPlan,
  selectedId,
  onSelect,
  onPlace,
}: {
  areaId: string;
  // Every table of this area; the ones off the plan come in through the tray
  tables: Table[];
  offPlan: Table[];
  selectedId: string | undefined;
  onSelect: (id: string | undefined) => void;
  onPlace: (id: string, box: Box, label: string) => void;
}) {
  const planRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  // A drag ends with a click on the same spot: it must not count as a tap
  const dragged = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  // The same, for the release handler: it runs outside React's render
  const lastDrag = useRef<Drag | null>(null);
  const showDrag = (next: Drag | null) => {
    lastDrag.current = next;
    setDrag(next);
  };
  const [refused, setRefused] = useState<string>();

  const placed = tables.filter(isPlaced);
  const selected = [...tables, ...offPlan].find(({ id }) => id === selectedId);

  const cellAt = (clientX: number, clientY: number) => {
    const rect = planRef.current?.getBoundingClientRect();
    if (!rect) return null;
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    return {
      x: Math.floor(((clientX - rect.left) / rect.width) * GRID_COLUMNS),
      y: Math.floor(((clientY - rect.top) / rect.height) * GRID_ROWS),
    };
  };

  const describe = (table: Table, box: Box, mode: Drag["mode"]) =>
    mode === "resize" ? `${table.name} ${box.w} × ${box.h} oldu` : table.x === null ? `${table.name} plana kondu` : `${table.name} taşındı`;

  // Pointer down on a table, its handle or a tray item. Window listeners follow the pointer
  // even outside the plan; the drop happens on release.
  const start = (event: PointerEvent, table: Table, mode: Drag["mode"]) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    event.preventDefault();
    const origin = isPlaced(table) ? { x: table.x, y: table.y, w: table.w, h: table.h } : { x: 0, y: 0, w: table.w, h: table.h };
    const cell = cellAt(event.clientX, event.clientY);
    const grab = cell && isPlaced(table) ? { dx: cell.x - table.x, dy: cell.y - table.y } : { dx: Math.floor(table.w / 2), dy: Math.floor(table.h / 2) };
    gesture.current = { id: table.id, mode, from: { x: event.clientX, y: event.clientY }, grab, origin, moved: false };

    const move = (e: globalThis.PointerEvent) => {
      const g = gesture.current;
      if (!g) return;
      if (!g.moved && Math.hypot(e.clientX - g.from.x, e.clientY - g.from.y) < 4) return;
      g.moved = true;
      const c = cellAt(e.clientX, e.clientY);
      if (!c) {
        showDrag(null);
        return;
      }
      const box =
        g.mode === "resize"
          ? clampToGrid({ x: g.origin.x, y: g.origin.y, w: c.x - g.origin.x + 1, h: c.y - g.origin.y + 1 })
          : clampToGrid({ x: c.x - g.grab.dx, y: c.y - g.grab.dy, w: g.origin.w, h: g.origin.h });
      showDrag({ id: g.id, mode: g.mode, box, ok: fits(g.id, box, placed) });
    };
    const up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      const g = gesture.current;
      const last = lastDrag.current;
      gesture.current = null;
      showDrag(null);
      if (!g?.moved) return;
      dragged.current = true;
      setTimeout(() => (dragged.current = false));
      onSelect(table.id);
      if (last?.ok) {
        const same =
          isPlaced(table) && last.box.x === table.x && last.box.y === table.y && last.box.w === table.w && last.box.h === table.h;
        if (!same) onPlace(table.id, last.box, describe(table, last.box, last.mode));
      } else if (last) {
        // Dropped on another table: it goes back, with a shake
        setRefused(table.id);
        setTimeout(() => setRefused(undefined), 400);
      }
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", up);
  };

  // A tap on an empty spot puts the selected table there, or as near as it fits
  const tapPlan = (event: React.MouseEvent) => {
    if (dragged.current) return;
    const hit = (event.target as HTMLElement).closest("[data-table-id]");
    if (hit) return;
    const cell = cellAt(event.clientX, event.clientY);
    if (!selected || !cell) {
      onSelect(undefined);
      return;
    }
    const spot = nearestFit(selected.id, boxAround(cell, selected), placed);
    if (spot) onPlace(selected.id, spot, describe(selected, spot, "move"));
  };

  const nudge = (event: KeyboardEvent, table: Table & { x: number; y: number }) => {
    const step = ARROWS[event.key];
    if (!step) return;
    event.preventDefault();
    const box = { x: table.x + step[0], y: table.y + step[1], w: table.w, h: table.h };
    if (fits(table.id, box, placed)) onPlace(table.id, box, `${table.name} taşındı`);
  };

  const dragging = drag && [...placed, ...offPlan].find(({ id }) => id === drag.id);

  return (
    <div className="grid gap-3">
      <div className="rounded-xl border bg-muted/40 p-3 sm:p-5">
        {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the tables are buttons with arrow keys; a tap on the floor is a shortcut */}
        <div
          ref={planRef}
          onClick={tapPlan}
          aria-label="Salon planı, düzenleniyor"
          className={`@container relative mx-auto aspect-[24/16] w-full max-w-[min(100%,calc((100dvh-12rem)*1.5))] touch-manipulation rounded-lg border bg-background bg-[radial-gradient(circle,var(--color-border)_1.3px,transparent_1.7px)] bg-size-[calc(100%/24)_calc(100%/16)] bg-position-[calc(100%/-48)_calc(100%/-32)] select-none ${selected && !isPlaced(selected) ? "cursor-crosshair" : ""}`}
        >
          {placed.map((table) => {
            const moving = drag?.id === table.id ? drag : null;
            return (
              <FloorTable
                key={table.id}
                table={moving ? { ...table, ...moving.box } : table}
                status={{ kind: "free", waiting: 0 }}
                editing
                selected={selectedId === table.id}
                onSelect={() => !dragged.current && onSelect(table.id)}
                onPointerDown={(event) => start(event, table, "move")}
                onKeyDown={(event) => nudge(event, table)}
                className={`cursor-grab ${moving ? `z-10 cursor-grabbing ${moving.ok ? "" : "opacity-60"}` : ""} ${refused === table.id ? "motion-safe:animate-shake" : ""}`}
              >
                {selectedId === table.id && (
                  <span
                    aria-hidden
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      start(event, table, "resize");
                    }}
                    className="absolute right-[calc(var(--cell)*0.3-8px)] bottom-[calc(var(--cell)*0.3-8px)] z-2 size-4 cursor-nwse-resize rounded-full border-2 border-primary bg-background pointer-coarse:hidden"
                  />
                )}
              </FloorTable>
            );
          })}
          {drag && (
            <span
              aria-hidden
              className={`pointer-events-none absolute z-0 rounded-md border-2 border-dashed ${drag.ok ? "border-primary bg-primary/5" : "border-destructive bg-destructive/5"}`}
              style={percent(drag.box)}
            />
          )}
          {drag && dragging && !isPlaced(dragging) && (
            <span
              aria-hidden
              className="pointer-events-none absolute grid place-content-center text-sm font-semibold"
              style={percent(drag.box)}
            >
              {dragging.name}
            </span>
          )}
        </div>
      </div>

      {selected && !isPlaced(selected) && (
        <p role="status" className="text-sm text-muted-foreground">
          {selected.name} için plana dokun{offPlan.length > 0 ? " ya da raftan sürükle" : ""}.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm" aria-label="Planda olmayan masalar">
        <span className="font-medium text-muted-foreground">{offPlan.length > 0 ? "Planda değil" : "Bütün masalar planda"}</span>
        {offPlan.map((table) => (
          <button
            key={table.id}
            type="button"
            aria-pressed={selectedId === table.id}
            onPointerDown={(event) => start(event, table, "move")}
            onClick={() => !dragged.current && onSelect(selectedId === table.id ? undefined : table.id)}
            className="cursor-grab touch-manipulation rounded-lg border border-dashed bg-background px-3 py-1.5 font-medium hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:border-solid aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary"
          >
            {table.name}
            <span className="ml-2 text-xs text-muted-foreground">{table.areaId === areaId ? `${table.seats} kişi` : "bölümsüz"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
