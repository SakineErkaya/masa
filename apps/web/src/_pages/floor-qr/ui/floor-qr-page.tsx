import { canEditFloor, floorSchema, tableCodesSchema } from "@repo/shared/floor";
import { buttonVariants } from "@repo/ui/components/button";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { requireSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { PageHeader } from "@/shared/ui";
import { PrintButton } from "./print-button";
import { QrCode } from "./qr-code";

export const metadata: Metadata = { title: "QR yazdır" };

const PER_PAGE = 6;
const header = {
  title: "QR yazdır",
  description: "Masalara konacak QR kartları: misafir okutunca o masanın menüsü açılır.",
  tips: ["A4'e sayfada 6 kart çıkar; kesik çizgilerden kes.", "Kodu yenilenen masanın kartını yeniden yazdır: eski kart artık çalışmaz."],
};

// The address guests reach, as this request reached us (localhost here, the real domain live)
async function siteOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

type Search = { masa?: string | string[]; bolum?: string | string[] };

// ?masa=<id>: one table, ?bolum=<id>: one area, nothing: every table.
// Only ids found in the restaurant's own list are used.
export async function FloorQrPage({ searchParams }: { searchParams: Promise<Search> }) {
  const session = await requireSession();
  if (!canEditFloor(session.role)) {
    return (
      <main className="grid gap-6">
        <PageHeader {...header} tips={[]} />
        <p>QR kartlarını yalnızca restoran sahibi ve müdür yazdırabilir.</p>
      </main>
    );
  }
  const [floor, { slug, codes }, search, origin] = await Promise.all([
    serverApiFetch("/floor", floorSchema),
    serverApiFetch("/floor/codes", tableCodesSchema),
    searchParams,
    siteOrigin(),
  ]);
  const table = floor.tables.find(({ id }) => id === search.masa);
  const area = floor.areas.find(({ id }) => id === search.bolum);
  const chosen = table ? [table] : area ? floor.tables.filter(({ areaId }) => areaId === area.id) : floor.tables;
  const cards = chosen.flatMap(({ id, name }) => {
    const code = codes.find((c) => c.id === id)?.code;
    return code ? [{ id, name, url: `${origin}/m/${slug}/${code}` }] : [];
  });
  const pages = Array.from({ length: Math.ceil(cards.length / PER_PAGE) }, (_, i) =>
    cards.slice(i * PER_PAGE, (i + 1) * PER_PAGE),
  );

  const scope = (href: string, label: string, current: boolean) => (
    <Link
      key={href}
      href={href}
      aria-current={current ? "page" : undefined}
      className={buttonVariants({ variant: current ? "default" : "outline", size: "sm" })}
    >
      {label}
    </Link>
  );

  return (
    <main className="grid gap-6 print:block">
      <div className="grid gap-4 print:hidden">
        <PageHeader {...header} actions={cards.length > 0 && <PrintButton />} />
        <nav aria-label="Hangi masalar" className="flex flex-wrap items-center gap-2">
          {table && scope(`/dashboard/floor/qr?masa=${table.id}`, table.name, true)}
          {floor.areas.map((a) => scope(`/dashboard/floor/qr?bolum=${a.id}`, a.name, !table && area?.id === a.id))}
          {scope("/dashboard/floor/qr", "Bütün masalar", !table && !area)}
          <span className="text-sm text-muted-foreground">
            {cards.length} kart, {pages.length} sayfa
          </span>
        </nav>
      </div>

      {cards.length === 0 && <p className="text-muted-foreground print:hidden">Yazdırılacak masa yok.</p>}

      <div className="grid justify-items-center gap-6 rounded-xl bg-muted p-6 print:block print:bg-transparent print:p-0">
        {pages.map((page, i) => (
          <section
            key={i}
            aria-label={`Sayfa ${i + 1}`}
            className="grid aspect-[210/297] w-full max-w-[210mm] grid-cols-2 grid-rows-3 bg-white p-[10mm] text-[#241520] shadow-sm print:w-[210mm] print:max-w-none print:break-after-page print:shadow-none"
          >
            {page.map((card) => (
              <div
                key={card.id}
                className="grid content-center justify-items-center gap-[2mm] border border-dashed border-[#d6cbd3] p-[5mm] text-center"
              >
                <span className="text-[10pt] text-[#5e4a59]">{session.restaurant.name}</span>
                <strong className="text-[20pt] leading-tight font-semibold">{card.name}</strong>
                <QrCode value={card.url} className="size-[44mm]" />
                <p className="max-w-[55mm] text-[10pt] leading-snug">Menüyü görmek ve sipariş vermek için okutun</p>
              </div>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}
