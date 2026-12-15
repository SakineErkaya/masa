"use client";

import { formatKurus } from "@repo/shared/money";
import { buttonVariants } from "@repo/ui/components/button";
import { Sheet, SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import Link from "next/link";
import { useState } from "react";
import { menuHref, StationShares, summarizeItems, type MenuCategory } from "@/entities/menu";
import { matchesSearch } from "@/shared/lib";
import { ChoiceGroup, DataTable, Detail, DetailList, type Column } from "@/shared/ui";

type Row = ReturnType<typeof toRow>;
type Show = "all" | "sold-out" | "check";

const toRow = (category: MenuCategory) => ({ ...category, summary: summarizeItems(category.items) });

const showOptions: { value: Show; label: string }[] = [
  { value: "all", label: "Tümü" },
  { value: "sold-out", label: "Tükeneni olan" },
  { value: "check", label: "Kontrol edilecek" },
];

const price = (kurus: number | undefined) => (kurus === undefined ? "Yok" : formatKurus(kurus));

const columns: [Column<Row>, ...Column<Row>[]] = [
  {
    id: "name",
    header: "Kategori",
    cell: (row) => <span className="text-base font-semibold">{row.name}</span>,
    sortValue: (row) => row.name,
  },
  {
    id: "items",
    header: "Ürün",
    cell: (row) => <span className="tabular-nums">{row.summary.itemCount}</span>,
    sortValue: (row) => row.summary.itemCount,
    align: "right",
  },
  {
    id: "sold-out",
    header: "Tükenen",
    cell: ({ summary: { soldOutCount } }) => (
      <span className={`tabular-nums ${soldOutCount > 0 ? "font-semibold text-destructive" : ""}`}>{soldOutCount}</span>
    ),
    sortValue: (row) => row.summary.soldOutCount,
    align: "right",
  },
  {
    id: "check",
    header: "Kontrol",
    cell: (row) => <span className="tabular-nums">{row.summary.needsCheckCount}</span>,
    sortValue: (row) => row.summary.needsCheckCount,
    align: "right",
    hideBelow: "md",
  },
  {
    id: "min",
    header: "En düşük",
    cell: (row) => <span className="tabular-nums">{price(row.summary.prices?.min)}</span>,
    sortValue: (row) => row.summary.prices?.min ?? 0,
    align: "right",
    hideBelow: "lg",
  },
  {
    id: "average",
    header: "Ortalama",
    cell: (row) => <span className="tabular-nums">{price(row.summary.prices?.average)}</span>,
    sortValue: (row) => row.summary.prices?.average ?? 0,
    align: "right",
    hideBelow: "md",
  },
  {
    id: "max",
    header: "En yüksek",
    cell: (row) => <span className="tabular-nums">{price(row.summary.prices?.max)}</span>,
    sortValue: (row) => row.summary.prices?.max ?? 0,
    align: "right",
    hideBelow: "lg",
  },
];

export function CategoryOverview({ categories }: { categories: MenuCategory[] }) {
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<Show>("all");
  const [open, setOpen] = useState(false);
  // Kept after closing, so the panel still has its content while it slides away
  const [openId, setOpenId] = useState<string>();

  const all = categories.map(toRow);
  const rows = all.filter(
    (row) =>
      matchesSearch(row.name, search) &&
      (show === "all" || (show === "sold-out" ? row.summary.soldOutCount : row.summary.needsCheckCount) > 0),
  );
  const current = all.find((row) => row.id === openId);

  return (
    <>
      <DataTable
        label="Kategoriler"
        rows={rows}
        columns={columns}
        rowKey={(row) => row.id}
        onOpenRow={(row) => {
          setOpenId(row.id);
          setOpen(true);
        }}
        openKey={open ? openId : undefined}
        empty={categories.length === 0 ? "Menüde henüz kategori yok." : "Bu aramaya uyan kategori yok."}
        search={{ value: search, onChange: setSearch, placeholder: "Kategori ara" }}
        filters={{
          activeCount: show === "all" ? 0 : 1,
          onClear: () => setShow("all"),
          content: <ChoiceGroup legend="Göster" options={showOptions} value={show} onChange={setShow} />,
        }}
      />

      <Sheet open={open} onOpenChange={setOpen}>
        {current && <CategorySummary row={current} />}
      </Sheet>
    </>
  );
}

function CategorySummary({ row: { id, name, items, summary } }: { row: Row }) {
  return (
    <>
      <SheetHeader title={name} description={`${summary.itemCount} ürün, ${summary.onSaleCount} tanesi satışta`} />
      <SheetBody className="grid content-start gap-7">
        <DetailList>
          <Detail label="Fiyat aralığı">
            {summary.prices ? `${formatKurus(summary.prices.min)} ile ${formatKurus(summary.prices.max)} arası` : "Ürün yok"}
          </Detail>
          <Detail label="Ortalama">{price(summary.prices?.average)}</Detail>
          <Detail label="Kontrol">
            {summary.needsCheckCount === 0 ? "Eksik yok" : `${summary.needsCheckCount} ürünün açıklaması veya alerjeni boş`}
          </Detail>
        </DetailList>

        <section className="grid gap-3">
          <h3 className="font-semibold">İstasyonlara dağılım</h3>
          <StationShares stations={summary.stations} />
        </section>

        {items.length > 0 && (
          <section className="grid gap-1">
            <h3 className="font-semibold">Ürünler</h3>
            <ul className="divide-y divide-border/60 text-sm">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={menuHref({ kategori: id, urun: item.id })}
                    className="flex justify-between gap-4 py-2.5 underline-offset-4 hover:underline"
                  >
                    <span>
                      {item.name}
                      {!item.isAvailable && <span className="ml-2 text-xs text-destructive">Tükendi</span>}
                    </span>
                    <span className="tabular-nums">{formatKurus(item.priceKurus)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </SheetBody>
      <SheetFooter>
        <Link href={menuHref({ kategori: id })} className={buttonVariants({ className: "w-full" })}>
          Menüde aç
        </Link>
      </SheetFooter>
    </>
  );
}
