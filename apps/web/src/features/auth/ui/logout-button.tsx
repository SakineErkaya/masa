"use client";

import { Button } from "@repo/ui/components/button";
import { LogOutIcon } from "lucide-react";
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
    <div className="grid w-full gap-1">
      {failed && <p role="alert" className="px-3 pt-1 text-sm text-destructive">Çıkış yapılamadı, tekrar deneyin.</p>}
      <Button
        variant="ghost"
        onClick={logout}
        disabled={pending}
        className="h-10 w-full justify-start gap-3 px-3"
      >
        <LogOutIcon aria-hidden className="size-4.5" />
        {pending ? "Çıkış yapılıyor…" : "Çıkış yap"}
      </Button>
    </div>
  );
}
