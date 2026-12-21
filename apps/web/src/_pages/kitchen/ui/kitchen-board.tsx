"use client";

import { stationLabel } from "@/entities/menu";
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { columnLayout, pack, type Block, type Piece } from "../model/columns";
import { dishKey, type Elsewhere, type Line, type Screen, type ScreenTicket, type StationGroup } from "../model/screen";
import { ContinuedHead, ElsewhereRow, GroupHeading, LineRow, TicketHead } from "./ticket-parts";

const MIN_COLUMN_PX = 272;
const GAP_PX = 12;

type Part = { kind: "line"; line: Line } | { kind: "group"; group: StationGroup } | { kind: "foot"; elsewhere: Elsewhere[] };

// A ticket as a list of parts the columns may be cut between
function partsOf(ticket: ScreenTicket, screen: Screen): Block<Part>[] {
  const parts: Block<Part>[] = [];
  const add = (key: string, data: Part) => parts.push({ key: `${ticket.orderId}:${key}`, height: 0, data });
  for (const group of ticket.groups) {
    if (screen === "PASS") add(`group:${group.station}`, { kind: "group", group });
    // On the pass a finished station is just its heading: its lines would take room from the work left
    if (screen !== "PASS" || !group.isComplete) for (const line of group.lines) add(`line:${line.id}`, { kind: "line", line });
  }
  if (ticket.elsewhere.length > 0) add("foot", { kind: "foot", elsewhere: ticket.elsewhere });
  return parts;
}

type Props = {
  tickets: ScreenTicket[];
  screen: Screen;
  litKey: string | null;
  onToggle: (line: Line, ticket: ScreenTicket) => void;
  onBump: (ticket: ScreenTicket) => void;
};

export function KitchenBoard({ tickets, screen, litKey, onToggle, onBump }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(new Map());

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const layout = size && columnLayout(size.width, MIN_COLUMN_PX, GAP_PX);
  const parts = new Map(tickets.map((ticket) => [ticket.orderId, partsOf(ticket, screen)]));

  // Real heights, read before paint: a choice that wraps to two lines must not push a dish off the screen
  useLayoutEffect(() => {
    const measured = new Map<string, number>();
    for (const element of measureRef.current?.querySelectorAll<HTMLElement>("[data-measure]") ?? []) {
      measured.set(element.dataset.measure ?? "", element.offsetHeight);
    }
    setHeights((current) =>
      current.size === measured.size && [...measured].every(([key, height]) => current.get(key) === height)
        ? current
        : measured,
    );
  });

  const head = Math.max(0, ...tickets.map((ticket) => heights.get(`${ticket.orderId}:head`) ?? 0));
  const columns =
    size && head > 0
      ? pack(
          tickets.map((ticket) => ({
            id: ticket.orderId,
            blocks: (parts.get(ticket.orderId) ?? []).map((part) => ({ ...part, height: heights.get(part.key) ?? 0 })),
          })),
          { columnHeight: size.height, head, contHead: heights.get("cont-head") ?? 0, gap: GAP_PX },
        )
      : [];
  const byId = new Map(tickets.map((ticket) => [ticket.orderId, ticket]));
  const hidden = layout ? Math.max(0, columns.length - layout.count) : 0;

  const renderPart = (part: Block<Part>, ticket: ScreenTicket): ReactNode => {
    const { data } = part;
    if (data.kind === "group") return <GroupHeading group={data.group} />;
    if (data.kind === "foot") return <ElsewhereRow elsewhere={data.elsewhere} />;
    return <LineRow line={data.line} isLit={litKey === dishKey(data.line)} onToggle={() => onToggle(data.line, ticket)} />;
  };
  const bumpLabel = (ticket: ScreenTicket) =>
    screen === "PASS" ? `${ticket.tableName}: hazır olanları servise çıkar` : `${ticket.tableName}: ${stationLabel[screen]} kısmı hazır`;

  const renderPiece = (piece: Piece<Part>) => {
    const ticket = byId.get(piece.id);
    if (!ticket) return null;
    return (
      <article key={`${piece.id}:${piece.isContinuation}`} className="overflow-hidden rounded-2xl bg-ticket">
        {piece.isContinuation ? (
          <ContinuedHead tableName={ticket.tableName} />
        ) : (
          <TicketHead ticket={ticket} bumpLabel={bumpLabel(ticket)} onBump={() => onBump(ticket)} />
        )}
        {piece.blocks.map((part) => (
          <div key={part.key} className="border-t border-kitchen-line first:border-t-0">
            {renderPart(part, ticket)}
          </div>
        ))}
      </article>
    );
  };

  return (
    <div className="relative min-h-0 min-w-0">
      <div ref={boxRef} className="absolute inset-0 m-4 overflow-x-auto overflow-y-hidden">
        {tickets.length === 0 ? (
          <div className="grid h-full place-items-center text-center">
            <p className="grid gap-1 text-xl font-extrabold">
              Bekleyen fiş yok
              <span className="text-base font-semibold text-kitchen-muted">Yeni sipariş gelince burada görünür.</span>
            </p>
          </div>
        ) : (
          <div className="flex h-full gap-3">
            {columns.map((column, i) => (
              <div key={i} className="flex shrink-0 flex-col gap-3" style={{ width: layout?.width }}>
                {column.map(renderPiece)}
              </div>
            ))}
          </div>
        )}
      </div>

      {hidden > 0 && (
        <p className="pointer-events-none absolute right-4 bottom-4 rounded-full border border-white/15 bg-kitchen px-3 py-1.5 font-semibold text-kitchen-muted">
          +{hidden} sütun
        </p>
      )}

      {/* The same parts, out of sight, at the column width: measured, never seen or read out */}
      <div
        ref={measureRef}
        aria-hidden
        inert
        className="invisible absolute top-0 left-0 -z-10"
        style={{ width: layout?.width ?? MIN_COLUMN_PX }}
      >
        <div data-measure="cont-head">
          <ContinuedHead tableName="Masa" />
        </div>
        {tickets.map((ticket) => (
          <Fragment key={ticket.orderId}>
            <div data-measure={`${ticket.orderId}:head`}>
              <TicketHead ticket={ticket} bumpLabel="" onBump={() => {}} />
            </div>
            {(parts.get(ticket.orderId) ?? []).map((part) => (
              <div key={part.key} data-measure={part.key} className="border-t border-kitchen-line">
                {renderPart(part, ticket)}
              </div>
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
