import { Check, Clock, Hourglass, TriangleAlert } from "lucide-react";
import { stationLabel } from "@/entities/menu";
import { type Elsewhere, type Level, type Line, type ScreenTicket, type StationGroup } from "../model/screen";

// The waiting time colors only the header; every body is the same calm color
const headColor: Record<Level, string> = {
  fresh: "bg-ticket-fresh text-ticket-fresh-foreground",
  soon: "bg-ticket-soon text-ticket-soon-foreground",
  late: "bg-ticket-late text-ticket-late-foreground",
};
// A shape as well as a color, for whoever can't tell yellow from red
const LevelIcon = { fresh: Clock, soon: Hourglass, late: TriangleAlert } satisfies Record<Level, unknown>;

const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

export function TicketHead({
  ticket,
  bumpLabel,
  onBump,
}: {
  ticket: ScreenTicket;
  bumpLabel: string;
  onBump?: () => void;
}) {
  const Icon = LevelIcon[ticket.level];
  return (
    <header
      className={`flex items-center gap-3 py-2.5 pr-2.5 pl-4 ${headColor[ticket.level]} ${ticket.isNew ? "motion-safe:animate-arrive" : ""}`}
    >
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-[1.75rem] leading-tight font-extrabold">{ticket.tableName}</h2>
        <p className="flex items-center gap-2 text-sm font-semibold opacity-80">
          {ticket.isNew && <span className="rounded-full bg-current/15 px-2 font-extrabold">Yeni</span>}
          Onay {hhmm(ticket.acceptedAt)}
        </p>
      </div>
      <p className="flex items-baseline gap-1 font-extrabold" aria-label={`${ticket.ageMin} dakikadır bekliyor`}>
        <Icon className="size-6 self-center" strokeWidth={2.5} aria-hidden />
        <span className="text-[1.75rem] leading-none tabular-nums">{ticket.ageMin}</span>
        <span className="text-sm">dk</span>
      </p>
      {onBump && (
        <button
          type="button"
          onClick={onBump}
          disabled={ticket.bumpIds.length === 0}
          aria-label={bumpLabel}
          className="grid size-14 shrink-0 place-items-center rounded-xl bg-current/15 outline-offset-2 focus-visible:outline-3 focus-visible:outline-current disabled:opacity-35 motion-safe:transition-transform motion-safe:active:scale-95"
        >
          <Check className="size-7" strokeWidth={3} aria-hidden />
        </button>
      )}
    </header>
  );
}

export function ContinuedHead({ tableName }: { tableName: string }) {
  return <p className="px-4 pt-2 pb-1 text-sm font-semibold text-kitchen-muted">{tableName}, devamı</p>;
}

export function LineRow({ line, isLit, onToggle }: { line: Line; isLit: boolean; onToggle?: () => void }) {
  const said = [line.quantity, line.name, ...line.choices, ...(line.note ? [`not: ${line.note}`] : [])].join(", ");
  return (
    <button
      type="button"
      onClick={onToggle}
      data-lit={isLit ? "" : undefined}
      aria-pressed={line.isDone}
      aria-label={`${said}. ${line.isDone ? "Hazır; geri almak için dokun" : "Hazır yapmak için dokun"}`}
      className="grid w-full grid-cols-[2.25rem_1fr_auto] items-start gap-x-2 px-4 py-2.5 text-left outline-offset-[-3px] focus-visible:outline-3 focus-visible:outline-white data-lit:bg-white/12 data-lit:shadow-[inset_4px_0_0_white] motion-safe:transition-colors"
    >
      <span className={`text-xl font-extrabold tabular-nums ${line.isDone ? "text-kitchen-muted" : ""}`}>{line.quantity}</span>
      <span className={`text-xl font-semibold ${line.isDone ? "text-kitchen-muted line-through decoration-2" : ""}`}>{line.name}</span>
      <Check
        className={`mt-1 size-5 text-kitchen-muted ${line.isDone ? "" : "invisible"}`}
        strokeWidth={3}
        aria-hidden
      />
      {line.choices.length > 0 && (
        <span className="col-start-2 col-end-4 text-base font-semibold text-kitchen-muted">{line.choices.join(", ")}</span>
      )}
      {/* The guest's own words: brighter than the choices, it is what gets missed */}
      {line.note && (
        <span className={`col-start-2 col-end-4 text-lg font-bold wrap-break-word italic ${line.isDone ? "text-kitchen-muted" : ""}`}>
          “{line.note}”
        </span>
      )}
    </button>
  );
}

export function GroupHeading({ group }: { group: StationGroup }) {
  return (
    <p className="flex items-center justify-between px-4 pt-2.5 pb-1 text-sm font-semibold text-kitchen-muted">
      <span>{stationLabel[group.station]}</span>
      {group.isComplete && (
        <span className="flex items-center gap-1 text-kitchen-foreground">
          <Check className="size-4" strokeWidth={3} aria-hidden />
          {group.portions} ürün hazır
        </span>
      )}
    </p>
  );
}

// What the table's other stations are doing: a grill cook sees the salad is still waiting
export function ElsewhereRow({ elsewhere }: { elsewhere: Elsewhere[] }) {
  return (
    <p className="px-4 py-2 text-sm font-semibold text-kitchen-muted">
      Masada ayrıca:{" "}
      {elsewhere.map((part, i) => (
        <span key={part.station}>
          {i > 0 && "; "}
          {stationLabel[part.station]} {part.portions}
          {part.isReady && <span className="text-kitchen-foreground">, hazır</span>}
        </span>
      ))}
    </p>
  );
}
