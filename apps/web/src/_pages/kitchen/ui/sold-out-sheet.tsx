"use client";

import type { Menu } from "@repo/shared/menu";
import { Sheet, SheetBody, SheetHeader } from "@repo/ui/components/sheet";
import { Switch } from "@repo/ui/components/switch";
import { useEffect, useState } from "react";
import { stationLabel } from "@/entities/menu";
import { kitchenApi } from "../api/kitchen-api";
import type { Screen } from "../model/screen";

// Sold out or back, for the dishes of this screen. Fetched when opened: the menu changes rarely,
// and only this panel needs it.
export function SoldOutSheet({ open, onOpenChange, screen }: { open: boolean; onOpenChange: (open: boolean) => void; screen: Screen }) {
  const [menu, setMenu] = useState<Menu>();
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!open) return;
    let current = true;
    setFailed(false);
    kitchenApi.menu().then(
      (next) => current && setMenu(next),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [open]);

  async function toggle(itemId: string, isAvailable: boolean) {
    const set = (value: boolean) =>
      setMenu((current) =>
        current && {
          categories: current.categories.map((category) => ({
            ...category,
            items: category.items.map((item) => (item.id === itemId ? { ...item, isAvailable: value } : item)),
          })),
        },
      );
    set(isAvailable);
    setError(undefined);
    try {
      await kitchenApi.setAvailability(itemId, isAvailable);
    } catch {
      set(!isAvailable);
      setError("Kaydedilemedi. Tekrar deneyin.");
    }
  }

  const categories = (menu?.categories ?? [])
    .map((category) => ({
      ...category,
      items: category.items.filter((item) => screen === "PASS" || item.station === screen),
    }))
    .filter((category) => category.items.length > 0);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetHeader
        title="Tükenenler"
        description={`${screen === "PASS" ? "Bütün" : stationLabel[screen]} ürünler. Kapalı olan misafir menüsünde "Tükendi" görünür.`}
      />
      <SheetBody className="grid content-start gap-6">
        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}
        {failed && <p className="text-sm text-muted-foreground">Menü yüklenemedi. Paneli kapatıp tekrar açın.</p>}
        {!menu && !failed && <p className="text-sm text-muted-foreground">Menü yükleniyor…</p>}
        {categories.map((category) => (
          <section key={category.id} className="grid gap-1">
            <h3 className="text-sm font-semibold text-muted-foreground">{category.name}</h3>
            <ul className="grid">
              {category.items.map((item) => (
                <li key={item.id}>
                  <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-b py-2 text-base">
                    <span className={item.isAvailable ? "" : "text-muted-foreground line-through"}>{item.name}</span>
                    <Switch
                      checked={item.isAvailable}
                      onCheckedChange={(checked) => void toggle(item.id, checked)}
                      aria-label={`${item.name}: ${item.isAvailable ? "satışta" : "tükendi"}`}
                    />
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </SheetBody>
    </Sheet>
  );
}
