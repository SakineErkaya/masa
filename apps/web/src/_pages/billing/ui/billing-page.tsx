import { billSchema, billsSchema, canTakePayments } from "@repo/shared/billing";
import type { Metadata } from "next";
import { requireSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { PageHeader } from "@/shared/ui";
import { BillingWorkspace } from "./billing-workspace";

export const metadata: Metadata = { title: "Kasa" };

const header = {
  title: "Kasa",
  description: "Açık masaların hesabı: ödeme al, masayı kapat.",
  tips: [
    "Ödeyenin ürünlerine dokun; paylaşılan tabağı Paylaş ile böl.",
    "Hiçbir şey seçmeden kalanın tamamını al ya da eşit böl.",
    "Hesap ödenince masayı kapat; yanlış ödemeyi geri alabilirsin.",
  ],
};

// ?check=<id>: opened from the Orders panel on that table
export async function BillingPage({ searchParams }: { searchParams: Promise<{ check?: string | string[] }> }) {
  const session = await requireSession();
  if (!canTakePayments(session.role)) {
    return (
      <main className="grid gap-6">
        <PageHeader {...header} tips={[]} />
        <p>Kasayı yalnızca restoran sahibi, müdür ve kasiyer kullanabilir.</p>
      </main>
    );
  }
  const [{ bills }, { check }] = await Promise.all([serverApiFetch("/bills", billsSchema), searchParams]);
  // Only an id from the list: nothing typed into the address goes to the API
  const shown = bills.find((bill) => bill.checkId === check) ?? bills[0];
  const bill = shown ? await serverApiFetch(`/checks/${shown.checkId}/bill`, billSchema) : null;
  return (
    <main className="grid gap-6">
      <PageHeader {...header} />
      <BillingWorkspace initial={{ bills, bill }} />
    </main>
  );
}
