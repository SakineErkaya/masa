import { Injectable } from "@nestjs/common";
import type { Allocation, PaymentMethod } from "@repo/shared/billing";
import type { Prisma } from "../../../generated/prisma/client";

const paymentFields = {
  id: true,
  method: true,
  amountKurus: true,
  tenderedKurus: true,
  createdAt: true,
  voidedAt: true,
  allocations: { select: { orderItemId: true, amountKurus: true, parts: true, count: true }, orderBy: { id: "asc" } },
} as const satisfies Prisma.PaymentSelect;
export type PaymentRow = Prisma.PaymentGetPayload<{ select: typeof paymentFields }>;

export type NewPayment = {
  restaurantId: string;
  checkId: string;
  takenById: string;
  idempotencyKey: string;
  method: PaymentMethod;
  amountKurus: number;
  tenderedKurus: number | null;
  allocations: readonly Allocation[];
};

// Every method takes the caller's transaction, like the check it belongs to
@Injectable()
export class PaymentRepository {
  // All of them, undone ones too (the desk shows those struck through), oldest first
  listForCheck(tx: Prisma.TransactionClient, restaurantId: string, checkId: string): Promise<PaymentRow[]> {
    return tx.payment.findMany({
      where: { restaurantId, checkId },
      orderBy: { createdAt: "asc" },
      select: paymentFields,
    });
  }

  findByKey(tx: Prisma.TransactionClient, checkId: string, idempotencyKey: string) {
    return tx.payment.findUnique({
      where: { checkId_idempotencyKey: { checkId, idempotencyKey } },
      select: paymentFields,
    });
  }

  findCheckId(tx: Prisma.TransactionClient, restaurantId: string, paymentId: string) {
    return tx.payment.findFirst({ where: { id: paymentId, restaurantId }, select: { checkId: true } });
  }

  // The payment and where its money went, in one go
  async create(tx: Prisma.TransactionClient, payment: NewPayment): Promise<string> {
    const { allocations, ...fields } = payment;
    const { id } = await tx.payment.create({ data: fields, select: { id: true } });
    if (allocations.length > 0) {
      await tx.paymentAllocation.createMany({
        data: allocations.map((a) => ({ ...a, restaurantId: payment.restaurantId, paymentId: id })),
      });
    }
    return id;
  }

  // Only if still standing: of two people undoing the same payment, one does it
  async void(tx: Prisma.TransactionClient, restaurantId: string, paymentId: string, userId: string): Promise<boolean> {
    const { count } = await tx.payment.updateMany({
      where: { id: paymentId, restaurantId, voidedAt: null },
      data: { voidedAt: new Date(), voidedById: userId },
    });
    return count === 1;
  }
}
