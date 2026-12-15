"use client";

import type { Category } from "@repo/shared/menu";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ApiError } from "@/shared/api";
import { menuApi } from "../api/menu-api";

type Mode = "view" | "rename" | "confirm-archive";

// Category title with its editing controls. `children` is the "add item" button,
// passed in by the page so this component stays about the category itself.
export function CategoryHeading({ category, children }: { category: Category; children?: ReactNode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("view");
  const [name, setName] = useState(category.name);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<unknown>) {
    startTransition(async () => {
      try {
        await action();
        setMode("view");
        setError(undefined);
        router.refresh();
      } catch (e) {
        // 409 from the API explains itself ("Kategoride 3 ürün var; ...")
        setError(e instanceof ApiError ? (e.fieldErrors.name?.[0] ?? e.message) : "İşlem yapılamadı.");
      }
    });
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    run(() => menuApi.updateCategory(category.id, { name }));
  }

  function cancel() {
    setMode("view");
    setName(category.name);
    setError(undefined);
  }

  return (
    <div className="grid gap-2 border-b pb-2">
      {mode === "rename" ? (
        <form onSubmit={rename} className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Kategori adı"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="max-w-xs"
            autoFocus
          />
          <Button type="submit" size="sm" disabled={pending}>
            Kaydet
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={cancel}>
            Vazgeç
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="mr-auto text-lg font-semibold tracking-tight">{category.name}</h2>
          {mode === "confirm-archive" ? (
            <>
              <span className="text-sm text-muted-foreground">Kategori kaldırılsın mı?</span>
              <Button
                size="sm"
                variant="destructive"
                disabled={pending}
                onClick={() => run(() => menuApi.archiveCategory(category.id))}
              >
                Evet, kaldır
              </Button>
              <Button size="sm" variant="ghost" onClick={cancel}>
                Vazgeç
              </Button>
            </>
          ) : (
            <>
              {children}
              <Button size="sm" variant="ghost" onClick={() => setMode("rename")}>
                Adını değiştir
              </Button>
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setMode("confirm-archive")}>
                Kaldır
              </Button>
            </>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
