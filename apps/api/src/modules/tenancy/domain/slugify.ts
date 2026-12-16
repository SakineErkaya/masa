// Turkish letters NFKD cannot decompose (ı, İ) or that need an explicit ASCII form
const TURKISH: Record<string, string> = {
  ç: "c", Ç: "c", ğ: "g", Ğ: "g", ı: "i", İ: "i", ö: "o", Ö: "o", ş: "s", Ş: "s", ü: "u", Ü: "u",
};

const MAX_LENGTH = 50;

// "Lezzet Durağı & Café" -> "lezzet-duragi-cafe"
export function slugify(input: string): string {
  const slug = input
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => TURKISH[ch] ?? ch)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip remaining accents: é -> e
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_LENGTH)
    .replace(/^-+|-+$/g, "");
  return slug || "restaurant";
}

// Only checks length and characters, so callers can skip the database for junk addresses.
// Dashes may repeat: withRandomSuffix() can cut a name right after one.
export function isSlug(input: string): boolean {
  return input.length <= MAX_LENGTH && /^[a-z0-9-]+$/.test(input);
}

// "lezzet-duragi" -> "lezzet-duragi-k3x9"; used when the plain slug is taken
export function withRandomSuffix(slug: string): string {
  const suffix = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
  return `${slug.slice(0, MAX_LENGTH - 5)}-${suffix}`;
}
