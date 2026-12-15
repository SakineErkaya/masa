"use client";

import { Button } from "@repo/ui/components/button";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ApiError } from "@/shared/api";

// Two clicks on purpose: removing something is a big change on a live menu.
// Archived, not deleted: past orders keep pointing at it.
export function ArchiveButton({
  label,
  archive,
  onArchived,
}: {
  label: string;
  archive: () => Promise<unknown>;
  onArchived: () => void;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      try {
        await archive();
        onArchived();
        router.refresh();
      } catch (e) {
        // 409 from the API explains itself ("Kategoride 3 ürün var; ...")
        setError(e instanceof ApiError ? e.message : "Kaldırılamadı. Tekrar deneyin.");
        setConfirming(false);
      }
    });
  }

  return (
    <div className="grid gap-1">
      {confirming ? (
        <div className="flex items-center gap-2 motion-safe:animate-reveal">
          <Button type="button" variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? "Kaldırılıyor…" : "Evet, kaldır"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
            Vazgeç
          </Button>
        </div>
      ) : (
        <Button type="button" variant="ghost" className="justify-self-start text-destructive" onClick={() => setConfirming(true)}>
          {label}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
