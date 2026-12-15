"use client";

import type { MenuItem } from "@repo/shared/menu";
import { Button } from "@repo/ui/components/button";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { menuApi } from "../api/menu-api";

// Two clicks on purpose: removing an item is a big change on a live menu.
// Archived, not deleted: past orders keep pointing at it.
export function ArchiveItemButton({ item, onArchived }: { item: MenuItem; onArchived: () => void }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function archive() {
    startTransition(async () => {
      try {
        await menuApi.archiveItem(item.id);
        onArchived();
        router.refresh();
      } catch {
        setFailed(true);
      }
    });
  }

  if (!confirming) {
    return (
      <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirming(true)}>
        Menüden kaldır
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="destructive" onClick={archive} disabled={pending}>
        {pending ? "Kaldırılıyor…" : "Evet, kaldır"}
      </Button>
      <Button type="button" variant="ghost" onClick={() => setConfirming(false)} disabled={pending}>
        Vazgeç
      </Button>
      {failed && <span className="text-sm text-destructive">Kaldırılamadı.</span>}
    </div>
  );
}
