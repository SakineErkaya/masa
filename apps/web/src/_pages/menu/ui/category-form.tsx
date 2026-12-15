"use client";

import type { Category } from "@repo/shared/menu";
import { Button } from "@repo/ui/components/button";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { ApiError } from "@/shared/api";
import { FormField } from "@/shared/ui";

// One field, two uses: a new category and renaming an existing one
export function CategoryForm({
  initialName = "",
  submitLabel,
  save,
  onSaved,
}: {
  initialName?: string;
  submitLabel: string;
  save: (name: string) => Promise<Category>;
  onSaved?: (category: Category) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const unchanged = name.trim() === "" || name.trim() === initialName;

  function submit(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      try {
        const category = await save(name);
        setError(undefined);
        onSaved?.(category);
        router.refresh();
      } catch (e) {
        setError(e instanceof ApiError ? (e.fieldErrors.name?.[0] ?? e.message) : "Kaydedilemedi. Tekrar deneyin.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-3" noValidate>
      <FormField
        label="Kategori adı"
        name="name"
        placeholder="Örneğin Kahvaltı"
        value={name}
        onChange={(e) => setName(e.target.value)}
        errors={error ? [error] : undefined}
      />
      <Button type="submit" disabled={pending || unchanged} className="justify-self-end">
        {pending ? "Kaydediliyor…" : submitLabel}
      </Button>
    </form>
  );
}
