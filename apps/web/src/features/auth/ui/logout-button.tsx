"use client";

import { Button } from "@repo/ui/components/button";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { z } from "zod";
import { apiFetch } from "@/shared/api";

export function LogoutButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function logout() {
    startTransition(async () => {
      try {
        // The API revokes the refresh token family and clears both cookies (204, no body)
        await apiFetch("/auth/logout", z.undefined(), { method: "POST" });
        router.replace("/login");
      } catch {
        // Cookies are still set if this failed: navigating away would look like a logout but isn't
        setFailed(true);
      }
    });
  }

  return (
    <div className="flex items-center gap-3">
      {failed && <span className="text-sm text-destructive">Çıkış yapılamadı, tekrar deneyin.</span>}
      <Button variant="outline" onClick={logout} disabled={pending}>
        {pending ? "Çıkış yapılıyor…" : "Çıkış yap"}
      </Button>
    </div>
  );
}
