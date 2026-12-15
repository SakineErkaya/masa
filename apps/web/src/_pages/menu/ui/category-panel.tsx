"use client";

import { formatKurus } from "@repo/shared/money";
import { SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import { StationShares, summarizeItems, type MenuCategory } from "@/entities/menu";
import { Detail, DetailList } from "@/shared/ui";
import { menuApi } from "../api/menu-api";
import { ArchiveButton } from "./archive-button";
import { CategoryForm } from "./category-form";

export function CategoryPanel({ category, onClose }: { category: MenuCategory; onClose: () => void }) {
  const summary = summarizeItems(category.items);
  return (
    <>
      <SheetHeader title={category.name} description="Kategorinin adı ve özeti" />
      <SheetBody className="grid content-start gap-7">
        <CategoryForm
          // Starts again from the saved name after a rename
          key={category.name}
          initialName={category.name}
          submitLabel="Adı kaydet"
          save={(name) => menuApi.updateCategory(category.id, { name })}
        />
        <DetailList>
          <Detail label="Satışta">
            {summary.onSaleCount} / {summary.itemCount} ürün
          </Detail>
          <Detail label="Ortalama fiyat">{summary.prices ? formatKurus(summary.prices.average) : "Yok"}</Detail>
          <Detail label="En yüksek">{summary.prices ? formatKurus(summary.prices.max) : "Yok"}</Detail>
        </DetailList>
        <section className="grid gap-3">
          <h3 className="font-semibold">İstasyonlara dağılım</h3>
          <StationShares stations={summary.stations} />
        </section>
      </SheetBody>
      <SheetFooter>
        {summary.itemCount === 0 ? (
          <ArchiveButton
            label="Kategoriyi kaldır"
            archive={() => menuApi.archiveCategory(category.id)}
            onArchived={onClose}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            Kategoriyi kaldırmak için önce içindeki ürünleri taşı veya kaldır.
          </p>
        )}
      </SheetFooter>
    </>
  );
}
