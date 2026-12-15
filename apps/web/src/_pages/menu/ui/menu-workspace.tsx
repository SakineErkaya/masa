"use client";

import { formatKurus } from "@repo/shared/money";
import { Button } from "@repo/ui/components/button";
import { Sheet, SheetBody, SheetHeader } from "@repo/ui/components/sheet";
import { PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { stationLabel, StationMark, summarizeItems, type MenuCategory, type MenuLink } from "@/entities/menu";
import { ChoiceGroup, DataTable, PageHeader, StatCard, StatCards, type Column } from "@/shared/ui";
import { menuApi } from "../api/menu-api";
import {
  countActive,
  filterRows,
  filtersFromLink,
  noFilters,
  toRows,
  type MenuFilters,
  type MenuRow,
} from "../model/filter-items";
import { AvailabilitySwitch } from "./availability-switch";
import { CategoryForm } from "./category-form";
import { CategoryPanel } from "./category-panel";
import { CategoryTabs } from "./category-tabs";
import { ItemForm } from "./item-form";
import { ItemPanel } from "./item-panel";

const statusOptions: { value: MenuFilters["status"]; label: string }[] = [
  { value: "all", label: "Tümü" },
  { value: "on-sale", label: "Satışta" },
  { value: "sold-out", label: "Tükendi" },
];
const stationOptions: { value: MenuFilters["station"]; label: string }[] = [
  { value: "all", label: "Tümü" },
  { value: "HOT", label: stationLabel.HOT },
  { value: "COLD", label: stationLabel.COLD },
  { value: "BAR", label: stationLabel.BAR },
];
const checkOptions: { value: MenuFilters["check"]; label: string }[] = [
  { value: "all", label: "Tümü" },
  { value: "any", label: "Eksiği olan" },
  { value: "description", label: "Açıklama yok" },
  { value: "allergens", label: "Alerjen yok" },
];

// Which surface is open. The target stays after closing, so the panel keeps its content while it slides away.
type Surface = { kind: "item" | "category"; id: string } | { kind: "new-item" | "new-category" };

// The whole menu page is one client component tree: search, tabs, filters and panels share this state.
// The data itself still comes from the server; after every write router.refresh() brings the new menu.
export function MenuWorkspace({
  categories,
  editable,
  link,
}: {
  categories: MenuCategory[];
  editable: boolean;
  link: MenuLink;
}) {
  const [categoryId, setCategoryId] = useState(link.kategori);
  const [filters, setFilters] = useState(() => filtersFromLink(link));
  const [search, setSearch] = useState("");
  const [surface, setSurface] = useState<Surface | undefined>(link.urun ? { kind: "item", id: link.urun } : undefined);
  const [open, setOpen] = useState(link.urun !== undefined);

  // A category that no longer exists (archived, or an old link) falls back to the whole menu
  const category = categories.find(({ id }) => id === categoryId);
  const categoryRows = toRows(categories, category?.id);
  const rows = filterRows(categoryRows, filters, search);
  const summary = summarizeItems(categoryRows);
  const scope = category?.name ?? "Bütün menü";

  const openItem = surface?.kind === "item" ? toRows(categories).find(({ id }) => id === surface.id) : undefined;
  const openCategory = surface?.kind === "category" ? categories.find(({ id }) => id === surface.id) : undefined;
  const isModal = surface?.kind === "new-item" || surface?.kind === "new-category";

  function show(next: Surface) {
    setSurface(next);
    setOpen(true);
  }
  const close = () => setOpen(false);

  // A stat card is a shortcut to one filter; a second click turns it off again
  function toggleFilter<K extends keyof MenuFilters>(key: K, value: MenuFilters[K]) {
    setFilters((current) => ({ ...noFilters, [key]: current[key] === value ? "all" : value }));
  }

  const columns: [Column<MenuRow>, ...Column<MenuRow>[]] = [
    {
      id: "name",
      header: "Ürün",
      cell: (row) => (
        <span className="grid gap-0.5">
          <span className={`text-base font-semibold transition-colors ${row.isAvailable ? "" : "text-muted-foreground"}`}>
            {row.name}
          </span>
          {row.description && <span className="text-muted-foreground max-sm:hidden">{row.description}</span>}
        </span>
      ),
      sortValue: (row) => row.name,
    },
    // Inside one category every row would say the same
    ...(category
      ? []
      : [
          {
            id: "category",
            header: "Kategori",
            cell: (row: MenuRow) => row.categoryName,
            sortValue: (row: MenuRow) => row.categoryName,
            hideBelow: "lg" as const,
          },
        ]),
    {
      id: "station",
      header: "İstasyon",
      cell: (row) => <StationMark station={row.station} />,
      sortValue: (row) => stationLabel[row.station],
      hideBelow: "md",
    },
    {
      id: "price",
      header: "Fiyat",
      cell: (row) => <span className="text-base tabular-nums">{formatKurus(row.priceKurus)}</span>,
      sortValue: (row) => row.priceKurus,
      align: "right",
    },
    {
      id: "status",
      header: "Durum",
      cell: (row) =>
        editable ? (
          <AvailabilitySwitch item={row} />
        ) : (
          <span className={row.isAvailable ? "" : "text-destructive"}>{row.isAvailable ? "Satışta" : "Tükendi"}</span>
        ),
      sortValue: (row) => (row.isAvailable ? "Satışta" : "Tükendi"),
    },
  ];

  return (
    <main className="grid grid-cols-1 gap-6">
      <PageHeader
        title="Menü"
        description="Misafirlerin göreceği menü: kategoriler, ürünler ve fiyatlar."
        tips={
          editable
            ? [
                "Bir ürüne dokun: özetini gör, fiyatını değiştir veya düzenle.",
                "Durum anahtarıyla ürünü anında tükendi yap.",
              ]
            : ["Bir ürüne dokun: içeriğini ve alerjenlerini gör."]
        }
        actions={
          editable &&
          categories.length > 0 && (
            <Button size="lg" className="px-4" onClick={() => show({ kind: "new-item" })}>
              <PlusIcon aria-hidden />
              Ürün ekle
            </Button>
          )
        }
      />

      <StatCards label={`Özet: ${scope}`}>
        <StatCard
          order={0}
          label="Satışta"
          value={`${summary.onSaleCount} / ${summary.itemCount}`}
          hint={scope}
          active={filters.status === "on-sale"}
          onClick={() => toggleFilter("status", "on-sale")}
        />
        <StatCard
          order={1}
          label="Tükenen"
          value={String(summary.soldOutCount)}
          hint={scope}
          active={filters.status === "sold-out"}
          onClick={() => toggleFilter("status", "sold-out")}
        />
        <StatCard
          order={2}
          label="Kontrol edilecek"
          value={String(summary.needsCheckCount)}
          hint="Açıklaması veya alerjeni boş"
          active={filters.check === "any"}
          onClick={() => toggleFilter("check", "any")}
        />
        <StatCard
          order={3}
          label="Ortalama fiyat"
          value={summary.prices ? formatKurus(summary.prices.average) : "Yok"}
          hint={scope}
        />
      </StatCards>

      <DataTable
        label="Ürünler"
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        onOpenRow={(row) => show({ kind: "item", id: row.id })}
        openKey={open ? openItem?.id : undefined}
        empty={
          categories.length === 0
            ? editable
              ? "Menü boş. İlk kategoriyi ekleyerek başla."
              : "Menüde henüz ürün yok."
            : categoryRows.length === 0
              ? "Bu kategoride henüz ürün yok."
              : "Bu arama ve filtrelere uyan ürün yok."
        }
        search={{ value: search, onChange: setSearch, placeholder: "Ürün ara" }}
        filters={{
          activeCount: countActive(filters),
          onClear: () => setFilters(noFilters),
          content: (
            <>
              <ChoiceGroup
                legend="Durum"
                options={statusOptions}
                value={filters.status}
                onChange={(status) => setFilters({ ...filters, status })}
              />
              <ChoiceGroup
                legend="İstasyon"
                options={stationOptions}
                value={filters.station}
                onChange={(station) => setFilters({ ...filters, station })}
              />
              <ChoiceGroup
                legend="Kontrol"
                options={checkOptions}
                value={filters.check}
                onChange={(check) => setFilters({ ...filters, check })}
              />
            </>
          ),
        }}
        tabs={
          <>
            <CategoryTabs
              categories={categories}
              selectedId={category?.id}
              onSelect={setCategoryId}
              onAdd={editable ? () => show({ kind: "new-category" }) : undefined}
            />
            {category && editable && (
              <div className="flex items-center justify-between gap-4 border-t px-4 py-2 motion-safe:animate-reveal">
                <h2 className="font-semibold">{category.name}</h2>
                <Button variant="ghost" size="sm" onClick={() => show({ kind: "category", id: category.id })}>
                  <PencilIcon aria-hidden />
                  Kategoriyi düzenle
                </Button>
              </div>
            )}
          </>
        }
      />

      <Sheet open={open && !isModal} onOpenChange={setOpen}>
        {openItem && (
          <ItemPanel key={openItem.id} item={openItem} categories={categories} editable={editable} onClose={close} />
        )}
        {openCategory && <CategoryPanel key={openCategory.id} category={openCategory} onClose={close} />}
      </Sheet>

      <Sheet side="center" open={open && isModal} onOpenChange={setOpen}>
        {surface?.kind === "new-item" && categories[0] && (
          <>
            <SheetHeader title="Yeni ürün" description="Ad ve fiyat yeterli, gerisini sonra da doldurabilirsin." />
            <ItemForm
              mode="create"
              categoryId={category?.id ?? categories[0].id}
              categories={categories}
              onCancel={close}
              onSaved={(item) => {
                // Show the new item where it landed, whatever was filtered before
                setCategoryId(item.categoryId);
                setFilters(noFilters);
                setSearch("");
                close();
              }}
            />
          </>
        )}
        {surface?.kind === "new-category" && (
          <>
            <SheetHeader title="Yeni kategori" description="Menünün bir bölümü: Çorbalar, Kahvaltı, İçecekler gibi." />
            <SheetBody>
              <CategoryForm
                submitLabel="Kategoriyi ekle"
                save={(name) => menuApi.createCategory({ name })}
                onSaved={(created) => {
                  setCategoryId(created.id);
                  close();
                }}
              />
            </SheetBody>
          </>
        )}
      </Sheet>
    </main>
  );
}
