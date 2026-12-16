"use client";

import type { Allergen, Category, MenuItem } from "@repo/shared/menu";
import { Button } from "@repo/ui/components/button";
import { Checkbox } from "@repo/ui/components/checkbox";
import { Label } from "@repo/ui/components/label";
import { SheetBody, SheetFooter } from "@repo/ui/components/sheet";
import { Textarea } from "@repo/ui/components/textarea";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { allergenLabel, stationLabel } from "@/entities/menu";
import { ApiError } from "@/shared/api";
import { ChoiceGroup, FormError, FormField } from "@/shared/ui";
import { menuApi } from "../api/menu-api";
import { emptyItemForm, itemToForm, toItemInput, type FieldErrors, type ItemFormValues } from "../model/item-form";
import { vatRates } from "../model/vat-rates";

const stationOptions = (["HOT", "COLD", "BAR"] as const).map((value) => ({ value, label: stationLabel[value] }));
const vatOptions = vatRates.map((value) => ({ value, label: `%${value}` }));
const allergens = Object.keys(allergenLabel) as Allergen[];

type Props = {
  categories: Category[];
  onSaved: (item: MenuItem) => void;
  onCancel: () => void;
} & ({ mode: "create"; categoryId: string } | { mode: "edit"; item: MenuItem });

// The fields of an item, for both the "new item" modal and the summary panel.
// It unmounts when its surface closes, so an abandoned edit never comes back.
export function ItemForm(props: Props) {
  const router = useRouter();
  const [values, setValues] = useState<ItemFormValues>(() =>
    props.mode === "create" ? emptyItemForm(props.categoryId) : itemToForm(props.item),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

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
        let saved: MenuItem;
        if (props.mode === "create") {
          saved = await menuApi.createItem(result.input);
        } else {
          // Sold-out state and order are edited elsewhere: don't let the form's defaults overwrite them
          const { isAvailable: _a, position: _p, ...changes } = result.input;
          saved = await menuApi.updateItem(props.item.id, changes);
        }
        props.onSaved(saved);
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

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col motion-safe:animate-reveal" noValidate>
      <SheetBody className="grid content-start gap-5">
        <FormError message={formError} />
        <FormField
          label="Ad"
          name="name"
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          errors={errors.name}
        />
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
        {props.categories.length > 1 && (
          <ChoiceGroup
            legend="Kategori"
            options={props.categories.map((c) => ({ value: c.id, label: c.name }))}
            value={values.categoryId}
            onChange={(v) => set("categoryId", v)}
          />
        )}
        <div className="flex flex-wrap gap-x-8 gap-y-5">
          <ChoiceGroup legend="KDV" options={vatOptions} value={values.vatRate} onChange={(v) => set("vatRate", v)} />
          <ChoiceGroup
            legend="Hazırlandığı istasyon"
            options={stationOptions}
            value={values.station}
            onChange={(v) => set("station", v)}
          />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Alerjenler</legend>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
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
      </SheetBody>
      <SheetFooter className="justify-end">
        <Button type="button" variant="ghost" onClick={props.onCancel} disabled={pending}>
          Vazgeç
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Kaydediliyor…" : props.mode === "create" ? "Ürünü ekle" : "Değişiklikleri kaydet"}
        </Button>
      </SheetFooter>
    </form>
  );
}
