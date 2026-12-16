"use client";

import type { MenuItem } from "@repo/shared/menu";
import { Button } from "@repo/ui/components/button";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition, type ChangeEvent } from "react";
import { ApiError } from "@/shared/api";
import { menuApi } from "../api/menu-api";
import { checkPhotoFile, photoAccept, photoTooLarge } from "../model/photo-file";
import { ArchiveButton } from "./archive-button";

function uploadError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 413) return photoTooLarge;
    if (error.fieldErrors.image?.[0]) return error.fieldErrors.image[0];
  }
  return "Fotoğraf yüklenemedi. Tekrar deneyin.";
}

// The photo in the round crop guests see on the QR menu, so a bad crop shows up here first
export function PhotoEditor({ item, editable }: { item: MenuItem; editable: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  // The chosen file shows right away; if the upload fails, the saved photo comes back by itself
  const [src, setOptimisticSrc] = useOptimistic(item.image?.thumbnailUrl);

  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so that choosing the same file again still fires a change event
    event.target.value = "";
    if (!file) return;
    const problem = checkPhotoFile(file);
    setError(problem);
    if (problem) return;

    startTransition(async () => {
      setOptimisticSrc(URL.createObjectURL(file));
      try {
        await menuApi.uploadItemImage(item.id, file);
        router.refresh();
      } catch (e) {
        setError(uploadError(e));
      }
    });
  }

  if (!editable && !src) return null;

  return (
    <section aria-label="Fotoğraf" className="flex items-center gap-5">
      <div className="grid size-28 shrink-0 place-items-center overflow-hidden rounded-full border bg-muted">
        {src ? (
          <Image
            src={src}
            alt={item.name}
            width={112}
            height={112}
            // The API already made a small WebP; Next has nothing left to optimize
            unoptimized
            onLoad={() => src.startsWith("blob:") && URL.revokeObjectURL(src)}
            className={`size-full object-cover transition-opacity ${pending ? "opacity-50" : ""}`}
          />
        ) : (
          // An empty plate: the rim inside the outer edge
          <span aria-hidden className="size-18 rounded-full border bg-background" />
        )}
      </div>

      {editable && (
        <div className="grid justify-items-start gap-1.5">
          <input ref={input} type="file" accept={photoAccept} onChange={upload} className="hidden" aria-hidden tabIndex={-1} />
          <Button variant="outline" onClick={() => input.current?.click()} disabled={pending}>
            {pending ? "Yükleniyor…" : src ? "Fotoğrafı değiştir" : "Fotoğraf ekle"}
          </Button>
          {item.image && !pending && (
            <ArchiveButton
              label="Fotoğrafı kaldır"
              archive={() => menuApi.removeItemImage(item.id)}
              onArchived={() => setError(undefined)}
            />
          )}
          <p aria-live="polite" className={`text-sm ${error ? "text-destructive" : "text-muted-foreground"}`}>
            {error ?? (src ? "" : "Yemek ortada olsun, kenarlar yuvarlak kesilir.")}
          </p>
        </div>
      )}
    </section>
  );
}
