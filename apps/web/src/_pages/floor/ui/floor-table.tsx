import { GRID_COLUMNS, GRID_ROWS, type FloorTable as Table } from "@repo/shared/floor";
import type { WaiterCallReason } from "@repo/shared/ordering";
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { chairsOf, type Chair } from "../model/chairs";
import { shortMinutes, type TableStatus } from "../model/table-status";

// Sizes are fractions of one grid cell (--cell, measured against the plan, a container)
const cell = (fraction: number) => `calc(var(--cell) * ${fraction})`;
const LONG = cell(0.5);
const SHORT = cell(0.18);
const EDGE = cell(0.06);

function chairStyle(chair: Chair): CSSProperties {
  if ("turn" in chair) {
    // On a ring between the table top and the edge of its cells, facing the centre
    const angle = chair.turn * 2 * Math.PI - Math.PI / 2;
    return {
      left: `${50 + 42 * Math.cos(angle)}%`,
      top: `${50 + 42 * Math.sin(angle)}%`,
      width: LONG,
      height: SHORT,
      transform: `translate(-50%, -50%) rotate(${angle + Math.PI / 2}rad)`,
    };
  }
  const along = `${chair.at * 100}%`;
  switch (chair.side) {
    case 0:
      return { left: along, top: EDGE, width: LONG, height: SHORT, translate: "-50% 0" };
    case 2:
      return { left: along, bottom: EDGE, width: LONG, height: SHORT, translate: "-50% 0" };
    case 1:
      return { top: along, right: EDGE, width: SHORT, height: LONG, translate: "0 -50%" };
    case 3:
      return { top: along, left: EDGE, width: SHORT, height: LONG, translate: "0 -50%" };
  }
}

// One color per meaning, the same as the cash desk: aubergine taken, orange needs someone,
// green paid
const surface: Record<TableStatus["kind"], string> = {
  free: "border-muted-foreground bg-background",
  open: "border-primary bg-primary/10",
  waiting: "border-attention bg-attention-tint",
  paid: "border-paid bg-paid-tint",
};

function tagOf(status: TableStatus) {
  switch (status.kind) {
    case "waiting":
      return { text: `${status.waiting} bekliyor`, className: "bg-attention text-white border-attention" };
    case "paid":
      return { text: "Ödendi", className: "bg-paid text-white border-paid" };
    case "open":
      return { text: shortMinutes(status.minutes), className: "bg-background border-border" };
    case "free":
      return null;
  }
}

export function describeStatus(status: TableStatus): string {
  switch (status.kind) {
    case "free":
      return "Boş";
    case "waiting":
      return `${status.waiting} sipariş onay bekliyor`;
    case "paid":
      return "Hepsi ödendi, kapatılabilir";
    case "open":
      return `Dolu, ${shortMinutes(status.minutes)} önce açıldı`;
  }
}

export const CALL_TEXT: Record<WaiterCallReason, string> = { WAITER: "Garson çağırıyor", BILL: "Hesap istiyor" };

// A table seen from above, with one chair per seat, placed on the plan's grid.
// While editing, statuses step aside: the selected table is the only colored one.
export function FloorTable({
  table,
  status,
  selected,
  onSelect,
  call,
  editing = false,
  className = "",
  onPointerDown,
  onKeyDown,
  children,
}: {
  table: Table & { x: number; y: number };
  status: TableStatus;
  selected: boolean;
  onSelect: () => void;
  // An open waiter call from this table
  call?: WaiterCallReason;
  editing?: boolean;
  className?: string;
  // Dragging and arrow keys, while editing
  onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  // The resize handle, while editing
  children?: ReactNode;
}) {
  const tag = editing ? null : tagOf(status);
  const look = editing
    ? selected
      ? "border-primary bg-primary text-primary-foreground"
      : surface.free
    : `${surface[status.kind]} ${selected ? "outline-3 outline-offset-2 outline-primary" : "outline-transparent"}`;
  const label = table.name.replace(/^Masa /, "");
  return (
    <button
      type="button"
      onClick={onSelect}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      aria-pressed={selected}
      aria-label={`${table.name}, ${table.seats} kişilik: ${describeStatus(status)}${call && !editing ? `, ${CALL_TEXT[call].toLowerCase()}` : ""}`}
      data-table-id={table.id}
      className={`group absolute rounded-lg outline-none [--cell:calc(100cqw/24)] focus-visible:ring-3 focus-visible:ring-ring/50 motion-safe:transition-[left,top,width,height] motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.2,0.8,0.2,1)] ${className}`}
      style={{
        left: `${(table.x / GRID_COLUMNS) * 100}%`,
        top: `${(table.y / GRID_ROWS) * 100}%`,
        width: `${(table.w / GRID_COLUMNS) * 100}%`,
        height: `${(table.h / GRID_ROWS) * 100}%`,
      }}
    >
      {/* Keyed by seats and shape: a new count brings the chairs in again, one after another */}
      {chairsOf(table).map((chair, i) => (
        <i key={`${table.seats}-${table.shape}-${i}`} aria-hidden className="absolute" style={chairStyle(chair)}>
          <i
            className={`block size-full rounded-full motion-safe:animate-pop ${editing && selected ? "bg-primary/40" : "bg-border"}`}
            style={{ animationDelay: `${i * 35}ms` }}
          />
        </i>
      ))}
      <span
        className={`absolute inset-[calc(var(--cell)*0.3)] grid place-content-center border-[1.5px] transition-[outline-color,background-color] group-hover:border-primary ${
          table.shape === "ROUND" ? "rounded-full" : "rounded-md"
        } ${look}`}
      >
        <b className="text-[calc(var(--cell)*0.62)] leading-none font-semibold tabular-nums">{label}</b>
      </span>
      {/* Only where the plan is wide enough; on a phone the color says it and a tap tells the rest */}
      {tag && (
        <em
          className={`absolute bottom-[calc(var(--cell)*0.3-0.7em)] left-1/2 z-1 hidden -translate-x-1/2 rounded-full @xl:block border px-2 text-xs font-semibold whitespace-nowrap not-italic ${tag.className}`}
        >
          {tag.text}
        </em>
      )}
      {/* On the table top's corner, phone included: a calling table is the one thing to spot */}
      {call && !editing && (
        <i
          aria-hidden
          className="absolute top-[calc(var(--cell)*0.3)] right-[calc(var(--cell)*0.3)] z-2 flex size-[max(1.125rem,calc(var(--cell)*0.6))] translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-attention text-white not-italic shadow-sm"
        >
          <span className="absolute inset-0 rounded-full bg-attention motion-safe:animate-ping motion-safe:[animation-duration:2s]" />
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className="relative size-[60%]">
            <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z" />
            <path d="M10 21h4" />
          </svg>
        </i>
      )}
      {children}
    </button>
  );
}
