"use client";

import type { Category } from "@repo/shared/menu";
import { formatKurus } from "@repo/shared/money";
import { Button } from "@repo/ui/components/button";
import { SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import { useState } from "react";
import { StationMark } from "@/entities/menu";
import { Detail, DetailList } from "@/shared/ui";
import { menuApi } from "../api/menu-api";
import type { MenuRow } from "../model/filter-items";
import { allergenNames } from "../model/labels";
import { ArchiveButton } from "./archive-button";
import { AvailabilitySwitch } from "./availability-switch";
import { ItemForm } from "./item-form";
import { PhotoEditor } from "./photo-editor";
import { PriceEditor } from "./price-editor";

// Everything about one item. It opens as a summary; "Düzenle" swaps in the full form in place,
// so the person never loses sight of which item they are on.
export function ItemPanel({
  item,
  categories,
  editable,
  onClose,
}: {
  item: MenuRow;
  categories: Category[];
  editable: boolean;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <>
        <SheetHeader title={item.name} description="Ürün bilgilerini düzenliyorsun." />
        <ItemForm
          mode="edit"
          item={item}
          categories={categories}
          onSaved={() => setEditing(false)}
          onCancel={() => setEditing(false)}
        />
      </>
    );
  }

  return (
    <>
      <SheetHeader title={item.name} description={item.categoryName} />
      <SheetBody className="grid content-start gap-6">
        <PhotoEditor item={item} editable={editable} />
        <PriceEditor item={item} editable={editable} />

        <div className="flex items-center justify-between rounded-lg bg-muted px-4 py-3">
          <div className="grid text-sm">
            <span className="font-medium">{item.isAvailable ? "Satışta" : "Tükendi"}</span>
            <span className="text-muted-foreground">
              {item.isAvailable ? "Misafirler sipariş edebilir." : "Menüde görünür, sipariş edilemez."}
            </span>
          </div>
          {editable && <AvailabilitySwitch item={item} hideLabel />}
        </div>

        <DetailList>
          <Detail label="Açıklama">{item.description ?? "Yazılmamış"}</Detail>
          <Detail label="İstasyon">
            <StationMark station={item.station} />
          </Detail>
          <Detail label="Alerjenler">{allergenNames(item.allergens) || "İşaretlenmemiş"}</Detail>
          <Detail label="KDV">%{item.vatRate}</Detail>
        </DetailList>

        {item.modifierGroups.length > 0 && (
          <section className="grid gap-3">
            <h3 className="font-semibold">Seçenekler</h3>
            {item.modifierGroups.map((group) => (
              <div key={group.id} className="grid gap-1 text-sm">
                <p className="font-medium">
                  {group.name}
                  <span className="ml-2 font-normal text-muted-foreground">
                    {group.minSelect > 0 ? "Zorunlu" : "İsteğe bağlı"}
                  </span>
                </p>
                <ul className="text-muted-foreground">
                  {group.modifiers.map((modifier) => (
                    <li key={modifier.id} className="flex justify-between gap-4 py-0.5">
                      {modifier.name}
                      {modifier.priceDeltaKurus > 0 && (
                        <span className="tabular-nums">+{formatKurus(modifier.priceDeltaKurus)}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
      </SheetBody>
      {editable && (
        <SheetFooter>
          <ArchiveButton label="Menüden kaldır" archive={() => menuApi.archiveItem(item.id)} onArchived={onClose} />
          <Button onClick={() => setEditing(true)}>Düzenle</Button>
        </SheetFooter>
      )}
    </>
  );
}
