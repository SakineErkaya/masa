// Money is always integer kuruş. These helpers convert to and from what people read and type,
// without ever going through a float (0.1 + 0.2 !== 0.3).

const liraGrouping = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

// 123450 -> "1.234,50"
export function formatKurusPlain(kurus: number): string {
  if (!Number.isSafeInteger(kurus)) throw new RangeError(`Not a whole kuruş amount: ${kurus}`);
  const sign = kurus < 0 ? "-" : "";
  const abs = Math.abs(kurus);
  const lira = Math.floor(abs / 100);
  const rest = abs % 100;
  return `${sign}${liraGrouping.format(lira)},${String(rest).padStart(2, "0")}`;
}

// 123450 -> "1.234,50 ₺" (Turkish style: the symbol after the amount)
export function formatKurus(kurus: number): string {
  return `${formatKurusPlain(kurus)} ₺`;
}

// Accepted: "349", "349,9", "349,90", "1.234,50", "1234,5" and, since people also type it,
// "349.90" (a dot followed by one or two digits). Returns null for anything else.
const TURKISH = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;
const DOT_DECIMAL = /^(\d+)\.(\d{1,2})$/;

export function parseTlToKurus(input: string): number | null {
  const text = input.replace(/\s|₺|tl/gi, "");
  const match = TURKISH.exec(text) ?? DOT_DECIMAL.exec(text);
  if (!match?.[1]) return null;
  const lira = Number(match[1].replaceAll(".", ""));
  const kurus = Number((match[2] ?? "").padEnd(2, "0"));
  const total = lira * 100 + kurus;
  return Number.isSafeInteger(total) ? total : null;
}

// Splits an amount into equal parts without losing a kuruş: 10000 in 3 → [3334, 3333, 3333].
// The leftover kuruş go to the first parts, so the same split always gives the same result.
export function splitKurus(totalKurus: number, parts: number): number[] {
  if (!Number.isSafeInteger(totalKurus) || totalKurus < 0) throw new RangeError(`Not a whole kuruş amount: ${totalKurus}`);
  if (!Number.isSafeInteger(parts) || parts < 1) throw new RangeError(`Cannot split into ${parts} parts`);
  const base = Math.floor(totalKurus / parts);
  const extra = totalKurus - base * parts;
  return Array.from({ length: parts }, (_, i) => base + (i < extra ? 1 : 0));
}
