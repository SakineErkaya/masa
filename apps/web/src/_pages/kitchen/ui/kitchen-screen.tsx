"use client";

import type { Role } from "@repo/shared/auth";
import { canSetAvailability } from "@repo/shared/menu";
import type { KitchenTickets } from "@repo/shared/ordering";
import { Ban, RotateCcw, TriangleAlert, WifiOff } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { stationLabel } from "@/entities/menu";
import { SlidingHighlight, useSlidingHighlight } from "@/shared/ui";
import { allDay, openPortions, SCREENS, ticketsFor, type Screen } from "../model/screen";
import { UNDO_MS, useKitchen } from "../model/use-kitchen";
import { useService } from "../model/use-service";
import { AllDayRail } from "./all-day-rail";
import { KitchenBoard } from "./kitchen-board";
import { SoldOutSheet } from "./sold-out-sheet";
import { UnpairButton } from "./unpair-button";

const screenLabel = (screen: Screen) => (screen === "PASS" ? "Pas" : stationLabel[screen]);
// In the address as words a cook can type: /kitchen?ekran=sicak
const SCREEN_PARAM: Record<Screen, string> = { HOT: "sicak", COLD: "soguk", BAR: "bar", PASS: "pas" };
const STORED_SCREEN = "masa.kitchen.screen";

// Which screen this tablet is: the address wins, then what it was last time
function savedScreen(): Screen | null {
  const fromUrl = new URLSearchParams(window.location.search).get("ekran");
  const byParam = SCREENS.find((screen) => SCREEN_PARAM[screen] === fromUrl);
  const stored = localStorage.getItem(STORED_SCREEN);
  return byParam ?? SCREENS.find((screen) => screen === stored) ?? null;
}

// `device`: set when a paired tablet opened the screen, not a person
type Props = { initial: KitchenTickets; role: Role; restaurantName: string; device: { name: string } | null };

export function KitchenScreen({ initial, role, restaurantName, device }: Props) {
  const kitchen = useKitchen(initial);
  const service = useService();
  const [screen, setScreen] = useState<Screen>("HOT");
  const [litKey, setLitKey] = useState<string | null>(null);
  const [soldOutOpen, setSoldOutOpen] = useState(false);
  const { containerRef, box } = useSlidingHighlight<HTMLDivElement>(screen);

  // localStorage exists only in the browser, so the saved screen is read after the first render
  useEffect(() => {
    const saved = savedScreen();
    if (saved) setScreen(saved);
  }, []);

  function choose(next: Screen) {
    setScreen(next);
    setLitKey(null);
    localStorage.setItem(STORED_SCREEN, next);
    const url = new URL(window.location.href);
    url.searchParams.set("ekran", SCREEN_PARAM[next]);
    history.replaceState(null, "", url);
  }

  const shown = useMemo(() => ticketsFor(kitchen.tickets, screen, kitchen.nowMs), [kitchen.tickets, screen, kitchen.nowMs]);
  const rows = useMemo(() => allDay(shown), [shown]);
  const late = shown.filter((ticket) => ticket.level === "late").length;
  const recall = kitchen.recallable(screen);

  // A chime for a ticket this screen hasn't shown before; switching screens is not an arrival
  const seen = useRef<{ screen: Screen; ids: Set<string> } | null>(null);
  const { chime } = service;
  useEffect(() => {
    const ids = new Set(shown.map((ticket) => ticket.orderId));
    const before = seen.current;
    if (before?.screen === screen && [...ids].some((id) => !before.ids.has(id))) chime();
    seen.current = { screen, ids: before?.screen === screen ? new Set([...before.ids, ...ids]) : ids };
  }, [shown, screen, chime]);

  const { toast, dismissToast } = kitchen;
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(dismissToast, UNDO_MS);
    return () => clearTimeout(timer);
  }, [toast, dismissToast]);

  const clock = new Date(kitchen.nowMs).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

  return (
    <div className="grid h-dvh grid-rows-[auto_1fr] overflow-hidden bg-kitchen text-kitchen-foreground select-none">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-kitchen-line px-5 py-3">
        <p className="text-2xl font-extrabold tabular-nums">{clock}</p>

        <div
          ref={containerRef}
          role="group"
          aria-label="Ekran"
          data-sliding={box && ""}
          className="group/options relative isolate order-last flex w-full rounded-xl bg-white/6 p-1 md:order-none md:w-auto"
        >
          <SlidingHighlight box={box} className="rounded-lg bg-white!" />
          {SCREENS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => choose(option)}
              aria-pressed={option === screen}
              data-current={option === screen ? "" : undefined}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xl font-semibold text-kitchen-muted outline-offset-2 focus-visible:outline-3 focus-visible:outline-white data-current:text-kitchen data-current:not-group-data-sliding/options:bg-white motion-safe:transition-colors md:flex-none"
            >
              {screenLabel(option)}
              <span className="font-extrabold tabular-nums">{openPortions(kitchen.tickets, option)}</span>
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {service.isStarted && !service.canKeepAwake && (
            <span className="px-3 py-2 text-base font-semibold text-kitchen-muted">Ekran kararabilir</span>
          )}
          {!kitchen.isLive && (
            <span className="flex items-center gap-2 rounded-lg px-3 py-2 text-base font-semibold text-kitchen-muted">
              <WifiOff className="size-5" aria-hidden />
              {kitchen.isStale ? "Bağlantı yok, liste eski olabilir" : "Yavaş güncelleniyor"}
            </span>
          )}
          {late > 0 && (
            <span className="flex items-center gap-2 rounded-lg bg-ticket-late px-3 py-2 text-lg font-extrabold text-ticket-late-foreground">
              <TriangleAlert className="size-5" strokeWidth={2.5} aria-hidden />
              {late} fiş gecikti
            </span>
          )}
          {canSetAvailability(role) && (
            <button
              type="button"
              onClick={() => setSoldOutOpen(true)}
              className="flex min-h-12 items-center gap-2 rounded-lg border border-white/20 px-4 text-lg font-semibold outline-offset-2 focus-visible:outline-3 focus-visible:outline-white"
            >
              <Ban className="size-5" aria-hidden />
              Tükenenler
            </button>
          )}
          {screen !== "PASS" && (
            <button
              type="button"
              onClick={() => kitchen.recall(screen)}
              disabled={!recall}
              aria-label={recall ? `Son biteni geri getir: ${recall.tableName}` : "Geri getirilecek fiş yok"}
              className="flex min-h-12 items-center gap-2 rounded-lg border border-white/20 px-4 text-lg font-semibold outline-offset-2 focus-visible:outline-3 focus-visible:outline-white disabled:opacity-35"
            >
              <RotateCcw className="size-5" aria-hidden />
              Son biten
            </button>
          )}
        </div>
      </header>

      <main className="grid min-h-0 grid-cols-1 lg:grid-cols-[1fr_15rem]">
        <KitchenBoard
          tickets={shown}
          screen={screen}
          litKey={litKey}
          onToggle={(line, ticket) =>
            // The last open line of a station finishes its part: same as the check button, with undo
            screen !== "PASS" && !line.isDone && ticket.bumpIds.length === 1
              ? kitchen.bump(ticket, screen)
              : kitchen.toggleItem(line.id, line.isDone)
          }
          onBump={(ticket) => kitchen.bump(ticket, screen)}
        />
        <AllDayRail rows={rows} litKey={litKey} onLight={(key) => setLitKey((current) => (current === key ? null : key))} />
      </main>

      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center px-4">
        {kitchen.error ? (
          <p role="alert" className="pointer-events-auto rounded-xl bg-ticket-late px-5 py-3 text-lg font-semibold text-ticket-late-foreground">
            {kitchen.error}
          </p>
        ) : (
          toast && (
            <p
              key={toast.id}
              className="pointer-events-auto flex items-center gap-4 rounded-xl bg-white py-2 pr-2 pl-5 text-lg font-semibold text-kitchen shadow-lg motion-safe:animate-reveal"
            >
              {toast.text}
              {toast.undo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.undo?.();
                    dismissToast();
                  }}
                  className="min-h-11 rounded-lg bg-kitchen px-4 font-extrabold text-kitchen-foreground"
                >
                  Geri al
                </button>
              )}
            </p>
          )
        )}
      </div>

      <SoldOutSheet open={soldOutOpen} onOpenChange={setSoldOutOpen} screen={screen} />

      {!service.isStarted && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-kitchen/95 px-6 text-center">
          <div className="grid max-w-sm justify-items-center gap-4">
            <p className="text-base font-semibold text-kitchen-muted">{restaurantName}</p>
            <h1 className="text-3xl font-extrabold">Mutfak ekranı</h1>
            <p className="text-lg text-kitchen-muted">Yeni fiş gelince ses çalar, ekran açık kalır.</p>
            <button
              type="button"
              onClick={service.start}
              autoFocus
              className="min-h-14 w-full rounded-xl bg-white text-xl font-extrabold text-kitchen outline-offset-4 focus-visible:outline-3 focus-visible:outline-white"
            >
              Başlat
            </button>
            {device && <UnpairButton name={device.name} />}
          </div>
        </div>
      )}
    </div>
  );
}
