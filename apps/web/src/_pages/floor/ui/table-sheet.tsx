import type { Role } from "@repo/shared/auth";
import { canTakePayments } from "@repo/shared/billing";
import { canEditFloor, type FloorTable } from "@repo/shared/floor";
import { formatKurus } from "@repo/shared/money";
import type { WaiterCall } from "@repo/shared/ordering";
import { Button, buttonVariants } from "@repo/ui/components/button";
import { SheetBody, SheetFooter, SheetHeader } from "@repo/ui/components/sheet";
import Link from "next/link";
import { Detail, DetailList } from "@/shared/ui";
import { shortMinutes, type TableStatus } from "../model/table-status";
import { CALL_TEXT, describeStatus } from "./floor-table";

// What a tap on a table shows: its state now, and where to go to act on it
export function TableSheet({
  table,
  status,
  check,
  role,
  call,
  onResolveCall,
}: {
  table: FloorTable;
  status: TableStatus;
  check?: { id: string; joinCode: string };
  role: Role;
  call?: WaiterCall;
  onResolveCall: (id: string) => void;
}) {
  const bill = status.kind === "free" ? null : status.bill;
  const minutes = status.kind === "free" ? null : status.minutes;
  return (
    <>
      <SheetHeader title={table.name} description={describeStatus(status)} />
      <SheetBody>
        <DetailList>
          {call && <Detail label="Çağrı">{CALL_TEXT[call.reason]}</Detail>}
          <Detail label="Kişi">{table.seats} kişilik</Detail>
          {minutes !== null && <Detail label="Açık">{shortMinutes(minutes)}</Detail>}
          {check && <Detail label="Masa kodu">{check.joinCode}</Detail>}
          {status.kind === "waiting" && <Detail label="Onay bekleyen">{status.waiting} sipariş</Detail>}
          {bill && (
            <>
              <Detail label="Hesap">{formatKurus(bill.totalKurus)}</Detail>
              <Detail label="Kalan">{formatKurus(bill.remainingKurus)}</Detail>
            </>
          )}
          {table.x === null && <Detail label="Plan">Henüz planda değil</Detail>}
        </DetailList>
      </SheetBody>
      <SheetFooter>
        <div className="flex flex-wrap gap-2">
          {call && <Button onClick={() => onResolveCall(call.id)}>Gittim</Button>}
          {status.kind === "waiting" && (
            <Link href="/dashboard/orders" className={buttonVariants({ variant: call ? "outline" : "default" })}>
              Siparişlere git
            </Link>
          )}
          {check && canTakePayments(role) && (
            <Link
              href={`/dashboard/billing?check=${check.id}`}
              className={buttonVariants({ variant: status.kind === "waiting" || call ? "outline" : "default" })}
            >
              Kasada aç
            </Link>
          )}
        </div>
        {canEditFloor(role) && (
          <Link href={`/dashboard/floor/qr?masa=${table.id}`} className={buttonVariants({ variant: "outline" })}>
            QR yazdır
          </Link>
        )}
      </SheetFooter>
    </>
  );
}
