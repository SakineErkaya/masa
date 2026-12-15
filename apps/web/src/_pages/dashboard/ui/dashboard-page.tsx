import { menuSchema } from "@repo/shared/menu";
import { formatKurus } from "@repo/shared/money";
import type { Metadata } from "next";
import { menuHref, summarizeItems } from "@/entities/menu";
import { canSeeSales } from "@/entities/session";
import { requireSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { PageHeader, StatCard, StatCards } from "@/shared/ui";
import { CategoryOverview } from "./category-overview";
import { SalesOverview } from "./sales-overview";

export const metadata: Metadata = { title: "Panel" };

// The menu numbers are real. Sales are sample data (labelled on the page) until the ordering module exists.
// The layout already checks the session, but a layout does not re-run on client navigation,
// so every page checks it again (cached, no extra request).
export async function DashboardPage() {
  const [session, { categories }] = await Promise.all([requireSession(), serverApiFetch("/menu", menuSchema)]);
  const summary = summarizeItems(categories.flatMap((category) => category.items));

  return (
    <main className="grid grid-cols-1 gap-6">
      <PageHeader
        title={`Hoş geldin, ${session.user.name}`}
        description={canSeeSales(session.role) ? "Satışların ve menünün durumu tek bakışta." : "Menünün durumu tek bakışta."}
        tips={["Bir karta dokun, menüde ilgili ürünleri gör.", "Bir kategoriye dokun, özeti yanda açılsın."]}
      />

      {canSeeSales(session.role) && <SalesOverview />}

      <h2 className="-mb-3 text-lg font-semibold tracking-tight">Menü</h2>
      <StatCards label="Menü özeti">
        <StatCard
          order={0}
          label="Satıştaki ürün"
          value={`${summary.onSaleCount} / ${summary.itemCount}`}
          hint="Menüdeki bütün ürünler içinde"
          href={menuHref({ durum: "satista" })}
        />
        <StatCard
          order={1}
          label="Tükenen ürün"
          value={String(summary.soldOutCount)}
          hint={summary.soldOutCount === 0 ? "Her şey satışta" : "Şu an sipariş edilemez"}
          href={menuHref({ durum: "tukendi" })}
        />
        <StatCard
          order={2}
          label="Kontrol edilecek"
          value={String(summary.needsCheckCount)}
          hint="Açıklaması veya alerjeni boş"
          href={menuHref({ kontrol: "eksik" })}
        />
        <StatCard
          order={3}
          label="Ortalama fiyat"
          value={summary.prices ? formatKurus(summary.prices.average) : "Yok"}
          hint={summary.prices ? `En yüksek ${formatKurus(summary.prices.max)}` : "Menüde ürün yok"}
        />
      </StatCards>

      <CategoryOverview categories={categories} />
    </main>
  );
}
