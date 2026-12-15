import { PlusIcon } from "lucide-react";
import type { MouseEvent } from "react";
import type { MenuCategory } from "@/entities/menu";
import { SlidingHighlight, useSlidingHighlight } from "@/shared/ui";

const tab =
  "flex h-9 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap hover:border-ring motion-safe:transition-colors motion-safe:duration-300 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-current:border-primary data-current:text-primary-foreground data-current:not-group-data-sliding/options:bg-primary";

// Splits the menu into its sections. Scrolls sideways on phones instead of wrapping into many rows.
export function CategoryTabs({
  categories,
  selectedId,
  onSelect,
  onAdd,
}: {
  categories: MenuCategory[];
  selectedId?: string;
  onSelect: (id?: string) => void;
  onAdd?: () => void;
}) {
  const total = categories.reduce((sum, category) => sum + category.items.length, 0);
  const { containerRef, box } = useSlidingHighlight<HTMLDivElement>(selectedId);

  function select(event: MouseEvent<HTMLButtonElement>, id?: string) {
    // On a phone, bring a half-hidden category (and the next one) into view
    event.currentTarget.scrollIntoView({ inline: "center", block: "nearest" });
    onSelect(id);
  }
  const selectedProps = (id?: string) => ({
    "aria-pressed": selectedId === id,
    "data-current": selectedId === id ? "" : undefined,
  });

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label="Kategoriler"
      data-sliding={box && ""}
      className="group/options relative isolate flex gap-2 overflow-x-auto px-3 pt-1 pb-3 scrollbar-none motion-safe:scroll-smooth"
    >
      <SlidingHighlight box={box} className="rounded-full" />
      <button type="button" className={tab} {...selectedProps()} onClick={(event) => select(event)}>
        Tümü <span className="tabular-nums opacity-75">{total}</span>
      </button>
      {categories.map(({ id, name, items }) => (
        <button key={id} type="button" className={tab} {...selectedProps(id)} onClick={(event) => select(event, id)}>
          {name} <span className="tabular-nums opacity-75">{items.length}</span>
        </button>
      ))}
      {onAdd && (
        <button type="button" className={`${tab} border-dashed`} onClick={onAdd}>
          <PlusIcon aria-hidden className="size-4" />
          Kategori ekle
        </button>
      )}
    </div>
  );
}
