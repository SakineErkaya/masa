"use client";

import type { Allergen, Category, MenuItem } from "@repo/shared/menu";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/dialog";
import { Label } from "@repo/ui/components/label";
import { Textarea } from "@repo/ui/components/textarea";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactElement } from "react";
import { allergenLabel, stationLabel, vatRates } from "../model/labels";
import { ApiError } from "@/shared/api";
import { ChoiceGroup, FormError, FormField } from "@/shared/ui";
import { menuApi } from "../api/menu-api";
import { emptyItemForm, itemToForm, toItemInput, type FieldErrors, type ItemFormValues } from "../model/item-form";
import { ArchiveItemButton } from "./archive-item-button";

const stationOptions = (["HOT", "COLD", "BAR"] as const).map((value) => ({ value, label: stationLabel[value] }));
const vatOptions = vatRates.map((value) => ({ value, label: `%${value}` }));
const allergens = Object.keys(allergenLabel) as Allergen[];

type Props = { trigger: ReactElement; categories: Category[] } & (
  | { mode: "create"; categoryId: string }
  | { mode: "edit"; item: MenuItem }
);

export function ItemDialog(props: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<ItemFormValues>(() => initialValues(props));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onOpenChange(next: boolean) {
    // Start from the saved item every time: an abandoned edit must not come back
    if (next) {
      setValues(initialValues(props));
      setErrors({});
      setFormError(undefined);
    }
    setOpen(next);
  }

  function set<K extends keyof ItemFormValues>(key: K, value: ItemFormValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
    // The user is fixing this field: its old error no longer applies (the API calls price "priceKurus")
    const errorKey = key === "price" ? "priceKurus" : key;
    setErrors((current) => (current[errorKey] ? { ...current, [errorKey]: undefined } : current));
  }

  function toggleAllergen(allergen: Allergen, checked: boolean) {
    set("allergens", checked ? [...values.allergens, allergen] : values.allergens.filter((a) => a !== allergen));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = toItemInput(values);
    if (!result.ok) return setErrors(result.errors);

    startTransition(async () => {
      try {
        if (props.mode === "create") {
          await menuApi.createItem(result.input);
        } else {
          // Sold-out state and order are edited elsewhere: don't let the form's defaults overwrite them
          const { isAvailable: _a, position: _p, ...changes } = result.input;
          await menuApi.updateItem(props.item.id, changes);
        }
        setOpen(false);
        // Re-run the server component so the list shows what the API now has
        router.refresh();
      } catch (error) {
        if (error instanceof ApiError && Object.keys(error.fieldErrors).length > 0) {
          setErrors(error.fieldErrors);
        } else {
          setFormError("Kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.");
        }
      }
    });
  }

  const title = props.mode === "create" ? "Yeni ürün" : props.item.name;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={props.trigger} />
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Fiyat KDV dahil yazılır. Mutfakta hangi ekrana düşeceğini istasyon belirler.</DialogDescription>
        </DialogHeader>

        <form id="item-form" onSubmit={submit} className="grid gap-5" noValidate>
          <FormError message={formError} />
          <FormField
            label="Ad"
            name="name"
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            errors={errors.name}
            autoFocus
          />

          <div className="grid gap-2">
            <Label htmlFor="item-description">Açıklama</Label>
            <Textarea
              id="item-description"
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="İsteğe bağlı: içindekiler, porsiyon"
              rows={2}
            />
          </div>

          {props.mode === "edit" && props.categories.length > 1 && (
            <ChoiceGroup
              legend="Kategori"
              options={props.categories.map((c) => ({ value: c.id, label: c.name }))}
              value={values.categoryId}
              onChange={(v) => set("categoryId", v)}
            />
          )}

          <FormField
            label="Fiyat (₺)"
            name="price"
            inputMode="decimal"
            placeholder="149,90"
            value={values.price}
            onChange={(e) => set("price", e.target.value)}
            errors={errors.priceKurus}
            className="w-40 tabular-nums"
          />

          <div className="flex flex-wrap gap-x-8 gap-y-5">
            <ChoiceGroup legend="KDV" options={vatOptions} value={values.vatRate} onChange={(v) => set("vatRate", v)} />
            <ChoiceGroup
              legend="İstasyon"
              options={stationOptions}
              value={values.station}
              onChange={(v) => set("station", v)}
            />
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">Alerjenler</legend>
            <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
              {allergens.map((allergen) => (
                <label key={allergen} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={values.allergens.includes(allergen)}
                    onCheckedChange={(checked) => toggleAllergen(allergen, checked)}
                  />
                  {allergenLabel[allergen]}
                </label>
              ))}
            </div>
          </fieldset>
        </form>

        <DialogFooter className="sm:justify-between">
          {props.mode === "edit" ? (
            <ArchiveItemButton item={props.item} onArchived={() => setOpen(false)} />
          ) : (
            <span />
          )}
          <Button type="submit" form="item-form" disabled={pending}>
            {pending ? "Kaydediliyor…" : props.mode === "create" ? "Ürünü ekle" : "Değişiklikleri kaydet"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function initialValues(props: Props): ItemFormValues {
  return props.mode === "create" ? emptyItemForm(props.categoryId) : itemToForm(props.item);
}
