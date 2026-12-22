"use client";

import type { Device, Pairing } from "@repo/shared/device";
import { Button } from "@repo/ui/components/button";
import { SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import { CheckIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError } from "@/shared/api";
import { FormField } from "@/shared/ui";
import { devicesApi } from "../api/devices-api";

type Step = { kind: "name" } | { kind: "code"; pairing: Pairing; known: Set<string> } | { kind: "paired"; device: Device };

const message = (error: unknown) =>
  error instanceof ApiError && error.status < 500 ? error.message : "Kod alınamadı; bağlantını kontrol edip yeniden dene.";

// "4821 7730": the same grouping as the field on the tablet
const grouped = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

const remaining = (expiresAt: string, nowMs: number) => {
  const seconds = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - nowMs) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

// What "Tablet bağla" opens: a name, then the code to type on the tablet, then the tablet itself
// once it has used the code (the list is read every few seconds while the code is on screen)
export function PairSheet({ devices, onPaired }: { devices: Device[]; onPaired: (devices: Device[]) => void }) {
  const [step, setStep] = useState<Step>({ kind: "name" });
  const [name, setName] = useState("Mutfak tableti");
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const expired = step.kind === "code" && new Date(step.pairing.expiresAt).getTime() <= nowMs;

  // The countdown, and the look for the new tablet; both stop once the code is used or gone
  useEffect(() => {
    if (step.kind !== "code" || expired) return;
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    const look = setInterval(async () => {
      const { devices: now } = await devicesApi.list().catch(() => ({ devices: null }));
      const added = now?.find(({ id }) => !step.known.has(id));
      if (!now || !added) return;
      onPaired(now);
      setStep({ kind: "paired", device: added });
    }, 3000);
    return () => {
      clearInterval(tick);
      clearInterval(look);
    };
  }, [step, expired, onPaired]);

  const getCode = async () => {
    setPending(true);
    setError(undefined);
    try {
      const pairing = await devicesApi.createPairing(name.trim());
      setNowMs(Date.now());
      setStep({ kind: "code", pairing, known: new Set(devices.map(({ id }) => id)) });
    } catch (failure) {
      setError(message(failure));
    } finally {
      setPending(false);
    }
  };

  if (step.kind === "paired") {
    return (
      <>
        <SheetHeader title="Tablet bağlandı" description={step.device.name} />
        <SheetBody className="grid content-start justify-items-center gap-4 py-10 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-paid-tint text-paid motion-safe:animate-pop">
            <CheckIcon aria-hidden className="size-7" strokeWidth={2.5} />
          </span>
          <p className="max-w-xs text-muted-foreground">
            Tablet artık mutfak ekranını kendi başına açar. Ekranda &ldquo;Başlat&rdquo;a basınca ses ve ekran açık kalma çalışır.
          </p>
        </SheetBody>
      </>
    );
  }

  if (step.kind === "code") {
    return (
      <>
        <SheetHeader title="Tablette bu kodu yaz" description={name.trim()} />
        <SheetBody className="grid content-start gap-6">
          <ol className="grid list-decimal gap-1 pl-5 text-sm text-muted-foreground">
            <li>
              Tablette <span className="font-medium text-foreground">/kitchen/bagla</span> adresini aç.
            </li>
            <li>Aşağıdaki kodu yaz; tablet kendiliğinden bağlanır.</li>
          </ol>
          <p
            aria-live="polite"
            className={`text-center text-5xl font-semibold tracking-[0.12em] tabular-nums ${expired ? "text-muted-foreground line-through" : ""}`}
          >
            {grouped(step.pairing.code)}
          </p>
          <p role="status" className="text-center text-sm text-muted-foreground">
            {expired ? "Kodun süresi doldu." : `Tek kullanımlık; ${remaining(step.pairing.expiresAt, nowMs)} sonra geçersiz.`}
          </p>
        </SheetBody>
        <SheetFooter>
          {expired ? (
            <Button onClick={getCode} disabled={pending}>
              Yeni kod al
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Tablet bekleniyor…</p>
          )}
        </SheetFooter>
      </>
    );
  }

  return (
    <>
      <SheetHeader title="Tablet bağla" description="Mutfak ekranını kimsenin parolası olmadan açan bir tablet." />
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          void getCode();
        }}
      >
        <SheetBody className="grid content-start gap-4">
          <FormField
            label="Tabletin adı"
            name="name"
            value={name}
            maxLength={40}
            onChange={(event) => setName(event.target.value)}
            errors={error ? [error] : undefined}
          />
          <p className="text-sm text-muted-foreground">Listede böyle görünür; hangi tezgâhta durduğu yeter.</p>
        </SheetBody>
        <SheetFooter>
          <Button type="submit" disabled={pending || !name.trim()}>
            Kod al
          </Button>
        </SheetFooter>
      </form>
    </>
  );
}
