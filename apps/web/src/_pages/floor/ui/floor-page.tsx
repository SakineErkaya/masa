import { billsSchema, canTakePayments } from "@repo/shared/billing";
import { canEditFloor, floorSchema } from "@repo/shared/floor";
import { staffOrdersSchema } from "@repo/shared/ordering";
import { buttonVariants } from "@repo/ui/components/button";
import type { Metadata } from "next";
import Link from "next/link";
import { requireSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { PageHeader } from "@/shared/ui";
import { FloorWorkspace } from "./floor-workspace";

export const metadata: Metadata = { title: "Salon planı" };

// Every member sees the plan; only roles that take payments see what each table owes
export async function FloorPage() {
  const session = await requireSession();
  const withBills = canTakePayments(session.role);
  const [floor, service, bills] = await Promise.all([
    serverApiFetch("/floor", floorSchema),
    serverApiFetch("/orders", staffOrdersSchema),
    withBills ? serverApiFetch("/bills", billsSchema).then(({ bills }) => bills) : null,
  ]);
  return (
    <main className="grid gap-6">
      <PageHeader
        title="Salon planı"
        description="Salonun şu anki hali: hangi masa dolu, hangisi bekliyor."
        tips={[
          "Masaya dokun: ne zamandır açık, onay bekleyen sipariş, hesap.",
          "Turuncu masada onay bekleyen sipariş var; yeşil masanın hesabı ödendi.",
        ]}
        actions={
          canEditFloor(session.role) && (
            <Link href="/dashboard/floor/qr" className={buttonVariants({ variant: "outline" })}>
              QR yazdır
            </Link>
          )
        }
      />
      <FloorWorkspace initial={{ floor, service, bills }} role={session.role} />
    </main>
  );
}
