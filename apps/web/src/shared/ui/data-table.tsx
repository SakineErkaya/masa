"use client";

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react";
import { useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { sortRows, type SortDirection, type SortValue } from "../lib/sort-rows";

export type Column<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  // Columns without it cannot be sorted
  sortValue?: (row: T) => SortValue;
  align?: "right";
  // Less important columns leave on small screens; the summary panel still shows them
  hideBelow?: "md" | "lg";
};

type DataTableProps<T> = {
  label: string;
  rows: T[];
  // The first column names the row: it becomes the button that opens the summary
  columns: [Column<T>, ...Column<T>[]];
  rowKey: (row: T) => string;
  onOpenRow: (row: T) => void;
  openKey?: string;
  empty: ReactNode;
  search: { value: string; onChange: (value: string) => void; placeholder: string };
  // Left out where there is nothing to filter by (a short list): no button, no panel
  filters?: { content: ReactNode; activeCount: number; onClear: () => void };
  // Sits between the toolbar and the rows (category tabs on the menu page)
  tabs?: ReactNode;
};

const hidden = { md: "max-md:hidden", lg: "max-lg:hidden" };

export function DataTable<T>(props: DataTableProps<T>) {
  const { label, rows, columns, rowKey, onOpenRow, openKey, empty, search, filters, tabs } = props;
  const filterId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState<{ id: string; direction: SortDirection }>();

  const sortValue = columns.find((column) => column.id === sort?.id)?.sortValue;
  const sorted = sort && sortValue ? sortRows(rows, sortValue, sort.direction) : rows;

  // ascending, descending, then back to the menu's own order
  function nextSort(id: string) {
    setSort((current) => {
      if (current?.id !== id) return { id, direction: "asc" };
      return current.direction === "asc" ? { id, direction: "desc" } : undefined;
    });
  }

  function toggleFilters() {
    // On a phone the space above the table may be scrolled away: bring the panel into view
    if (!filtersOpen) filterRef.current?.scrollIntoView({ block: "nearest" });
    setFiltersOpen(!filtersOpen);
  }

  function onRowClick(event: MouseEvent, row: T) {
    // The whole row is a target, but a switch or a link inside it keeps its own meaning
    const control = (event.target as Element).closest("button, a, label, input");
    if (control && !control.hasAttribute("data-open-row")) return;
    onOpenRow(row);
  }

  const classOf = (column: Column<T>) =>
    `${column.align === "right" ? "text-right" : "text-left"} ${column.hideBelow ? hidden[column.hideBelow] : ""}`;

  return (
    <section
      aria-label={label}
      onKeyDown={(event) => event.key === "Escape" && setFiltersOpen(false)}
      className={`relative rounded-xl border bg-card transition-[border-radius] duration-300 ${filtersOpen ? "rounded-t-none" : ""}`}
    >
      {/* Rises from the table's top edge and covers the stat cards, so the rows below never move.
          This outer box only clips the movement (its padding leaves room for the shadow);
          inert keeps the closed filters out of the tab order. */}
      {filters && (
        <div
          id={filterId}
          ref={filterRef}
          inert={!filtersOpen}
          className="pointer-events-none absolute -inset-x-4 bottom-full z-20 scroll-mt-14 overflow-hidden px-[calc(1rem-1px)] pt-6"
        >
          <div
            className={`rounded-t-xl border border-b-0 bg-muted p-4 shadow-[0_-6px_20px] shadow-foreground/10 motion-safe:transition-[translate,visibility] motion-safe:duration-300 motion-safe:ease-out ${filtersOpen ? "pointer-events-auto translate-y-0" : "invisible translate-y-full"}`}
          >
            <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
              {filters.content}
              <div className="ml-auto flex gap-1">
                <Button variant="ghost" onClick={filters.onClear} disabled={filters.activeCount === 0}>
                  Temizle
                </Button>
                <Button variant="outline" onClick={() => setFiltersOpen(false)}>
                  Kapat
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 p-3">
        <div className="relative max-w-sm flex-1">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label={search.placeholder}
            placeholder={search.placeholder}
            value={search.value}
            onChange={(event) => search.onChange(event.target.value)}
            className="pl-8"
          />
        </div>
        {filters && (
          <Button
            variant="outline"
            aria-expanded={filtersOpen}
            aria-controls={filterId}
            onClick={toggleFilters}
            className="ml-auto"
          >
            <SlidersHorizontalIcon aria-hidden />
            Filtre{filters.activeCount > 0 && ` (${filters.activeCount})`}
          </Button>
        )}
      </div>

      {tabs}

      <p aria-live="polite" className="sr-only">
        {rows.length} sonuç
      </p>

      {sorted.length === 0 ? (
        <div className="border-t px-4 py-12 text-center text-muted-foreground">{empty}</div>
      ) : (
        <div className="overflow-x-auto border-t">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground">
              <tr className="border-b">
                {columns.map((column) => {
                  const direction = sort?.id === column.id ? sort.direction : undefined;
                  const Icon = direction === "asc" ? ArrowUpIcon : direction === "desc" ? ArrowDownIcon : ChevronsUpDownIcon;
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      aria-sort={direction && (direction === "asc" ? "ascending" : "descending")}
                      className={`px-4 py-2 font-medium whitespace-nowrap ${classOf(column)}`}
                    >
                      {column.sortValue ? (
                        <button
                          type="button"
                          onClick={() => nextSort(column.id)}
                          className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                        >
                          {column.header}
                          <Icon aria-hidden className={`size-3.5 ${direction ? "text-foreground" : "opacity-50"}`} />
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {sorted.map((row, index) => {
                const key = rowKey(row);
                const [first, ...rest] = columns;
                return (
                  <tr
                    key={key}
                    onClick={(event) => onRowClick(event, row)}
                    data-open={key === openKey || undefined}
                    className="cursor-pointer transition-colors hover:bg-muted/60 data-open:bg-accent motion-safe:animate-reveal"
                    // Capped, so a long list does not keep its last rows waiting
                    style={{ animationDelay: `${Math.min(index, 10) * 25}ms` }}
                  >
                    <th scope="row" className={`px-4 py-3 font-normal ${classOf(first)}`}>
                      <button
                        type="button"
                        data-open-row
                        className="rounded-sm text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        {first.cell(row)}
                      </button>
                    </th>
                    {rest.map((column) => (
                      <td key={column.id} className={`px-4 py-3 whitespace-nowrap ${classOf(column)}`}>
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
