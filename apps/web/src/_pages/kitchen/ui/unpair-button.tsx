"use client";

import { useState } from "react";
import { kitchenApi } from "../api/kitchen-api";

// Ends this tablet's pairing. Two steps: the tablet then needs a new code from the panel.
export function UnpairButton({ name }: { name: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);

  const unpair = async () => {
    setPending(true);
    // Whatever the answer, the cookies are gone or useless: start over on the pairing page
    await kitchenApi.unpair().catch(() => undefined);
    window.location.assign("/kitchen/bagla");
  };

  return (
    <div className="grid justify-items-center gap-2 text-base text-kitchen-muted">
      <p>Bu tablet: {name}</p>
      {asking ? (
        <div className="flex items-center gap-3">
          <span>Yeniden bağlamak için panelden kod gerekir.</span>
          <button type="button" onClick={unpair} disabled={pending} className="min-h-11 rounded-lg bg-white/10 px-4 font-semibold text-kitchen-foreground">
            Çıkar
          </button>
          <button type="button" onClick={() => setAsking(false)} className="min-h-11 px-2 font-semibold">
            Vazgeç
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className="min-h-11 px-3 font-semibold underline underline-offset-4">
          Bu tableti çıkar
        </button>
      )}
    </div>
  );
}
