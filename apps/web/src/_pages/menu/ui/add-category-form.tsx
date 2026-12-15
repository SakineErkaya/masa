"use client";

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ApiError } from "@/shared/api";
import { menuApi } from "../api/menu-api";

export function AddCategoryForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      try {
        await menuApi.createCategory({ name });
        setName("");
        setError(undefined);
        router.refresh();
      } catch (e) {
        setError(e instanceof ApiError ? (e.fieldErrors.name?.[0] ?? e.message) : "Kategori eklenemedi.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-2">
      <div className="flex gap-2">
        <Input
          aria-label="Yeni kategori adı"
          placeholder="Yeni kategori, örneğin Kahvaltı"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={error ? true : undefined}
          className="max-w-xs"
        />
        <Button type="submit" variant="outline" disabled={pending || name.trim() === ""}>
          Kategori ekle
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
