"use client";

import { Button } from "@repo/ui/components/button";
import { LogOutIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { z } from "zod";
import { apiFetch } from "@/shared/api";

// `collapsed`: the narrow sidebar shows only the icon; the faded text still names the button
export function LogoutButton({ collapsed = false }: { collapsed?: boolean }) {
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
      {failed && <p role="alert" className="px-3.5 text-sm text-destructive">Çıkış yapılamadı, tekrar deneyin.</p>}
      <Button
        variant="ghost"
        onClick={logout}
        disabled={pending}
        title={collapsed ? "Çıkış yap" : undefined}
        className="h-11 w-full justify-start gap-3 overflow-hidden px-3.5"
      >
        <LogOutIcon aria-hidden className="size-4.5" />
        <span className={`transition-opacity duration-200 ${collapsed ? "opacity-0" : ""}`}>
          {pending ? "Çıkış yapılıyor…" : "Çıkış yap"}
        </span>
      </Button>
    </div>
  );
}
