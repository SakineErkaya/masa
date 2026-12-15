"use client";

import type { MenuItem } from "@repo/shared/menu";
import { formatKurus, formatKurusPlain, parseTlToKurus } from "@repo/shared/money";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ApiError } from "@/shared/api";
import { menuApi } from "../api/menu-api";

// Changing a price is the most common edit, so it does not need the whole form.
// The API closes the old row in the price history and opens a new one.
export function PriceEditor({ item, editable }: { item: MenuItem; editable: boolean }) {
  const router = useRouter();
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    const priceKurus = parseTlToKurus(draft ?? "");
    if (priceKurus === null) return setError("Fiyatı 149,90 gibi yazın");
    startTransition(async () => {
      try {
        await menuApi.updateItem(item.id, { priceKurus });
        setDraft(undefined);
        setError(undefined);
        setSaved(true);
        router.refresh();
      } catch (e) {
        setError((e instanceof ApiError && e.fieldErrors.priceKurus?.[0]) || "Fiyat kaydedilemedi. Tekrar deneyin.");
      }
    });
  }

  function cancel() {
    setDraft(undefined);
    setError(undefined);
  }

  return (
    <div className="grid gap-1.5">
      {draft === undefined ? (
        <div className="flex min-h-9 flex-wrap items-center gap-3">
          {/* New key on a new price: the number animates in, so the change is noticed */}
          <p
            key={item.priceKurus}
            className="text-3xl font-semibold tracking-tight tabular-nums motion-safe:animate-reveal"
          >
            {formatKurus(item.priceKurus)}
          </p>
          {editable && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSaved(false);
                setDraft(formatKurusPlain(item.priceKurus));
              }}
            >
              Fiyatı değiştir
            </Button>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="flex min-h-9 flex-wrap items-center gap-2 motion-safe:animate-reveal" noValidate>
          <Input
            aria-label="Yeni fiyat (₺)"
            aria-invalid={error ? true : undefined}
            inputMode="decimal"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="w-32 tabular-nums"
            autoFocus
          />
          <Button type="submit" disabled={pending}>
            {pending ? "Kaydediliyor…" : "Kaydet"}
          </Button>
          <Button type="button" variant="ghost" onClick={cancel} disabled={pending}>
            Vazgeç
          </Button>
        </form>
      )}
      <p aria-live="polite" className={`text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}>
        {error ?? (saved ? "Yeni fiyat kaydedildi." : "KDV dahil")}
      </p>
    </div>
  );
}
