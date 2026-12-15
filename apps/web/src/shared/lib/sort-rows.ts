export type SortValue = string | number;
export type SortDirection = "asc" | "desc";

// tr: "ç" sorts after "c" and "ı" before "i"; numeric: "Masa 9" before "Masa 11"
const collator = new Intl.Collator("tr", { numeric: true });

// Returns a new array. Array.sort is stable, so equal rows keep the order the menu gave them.
export function sortRows<T>(rows: readonly T[], value: (row: T) => SortValue, direction: SortDirection): T[] {
  const sign = direction === "asc" ? 1 : -1;
  return [...rows].sort((rowA, rowB) => {
    const a = value(rowA);
    const b = value(rowB);
    const order = typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
    return sign * order;
  });
}
