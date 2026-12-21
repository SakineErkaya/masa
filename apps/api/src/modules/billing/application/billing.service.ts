import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  type HttpException,
} from "@nestjs/common";
import {
  billsSchema,
  paymentResultSchema,
  recordPaymentSchema,
  type Bill,
  type Bills,
  type PaymentResult,
} from "@repo/shared/billing";
import type { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client";
import { EventsService } from "../../../shared/events/events.service";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { CheckLedger } from "../../ordering/application/check-ledger";
import { billState, checkPayment, type PaymentProblem } from "../domain/bill";
import { PaymentRepository } from "../infrastructure/payment-repository";
import { standing, toBill } from "./bill-view";

type PaymentRequest = z.output<typeof recordPaymentSchema>;

// The cash desk: see what a table owes, take money, undo a payment, close the table
@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
    private readonly ledger: CheckLedger,
    private readonly payments: PaymentRepository,
  ) {}

  // Every open table with its totals. One small read per table: a restaurant has tens of them.
  async list(restaurantId: string): Promise<Bills> {
    const checks = await this.ledger.listOpen(restaurantId);
    const bills = await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const result: Bill[] = [];
      for (const check of checks) {
        result.push(await this.read(tx, restaurantId, check));
      }
      return result;
    });
    // The list's schema keeps the totals only: lines and payments are dropped by parse
    return billsSchema.parse({ bills });
  }

  async bill(restaurantId: string, checkId: string): Promise<Bill> {
    return this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const check = await this.ledger.findOpen(tx, restaurantId, checkId);
      if (!check) throw new NotFoundException();
      return this.read(tx, restaurantId, check);
    });
  }

  async recordPayment(
    restaurantId: string,
    checkId: string,
    userId: string,
    idempotencyKey: string,
    input: PaymentRequest,
  ): Promise<PaymentResult> {
    return this.events.transaction(restaurantId, async (tx, record) => {
      const locked = await this.ledger.lockOpen(tx, restaurantId, checkId);
      if (!locked) throw new NotFoundException("Bu masa kapalı ya da bulunamadı.");

      // A retry of a payment that went through: answer it again, charge nothing.
      // Before the version check, because that payment itself moved the version.
      const earlier = await this.payments.findByKey(tx, checkId, idempotencyKey);
      if (earlier) {
        if (earlier.method !== input.method || earlier.amountKurus !== input.amountKurus) {
          throw new ConflictException("Bu ödeme anahtarı başka bir ödeme için kullanılmış.");
        }
        return this.result(tx, restaurantId, checkId, earlier.id, earlier.tenderedKurus, earlier.amountKurus);
      }

      if (locked.version !== input.version) {
        throw new ConflictException("Hesap bu arada değişti. Güncel hâline bakıp tekrar deneyin.");
      }
      const lines = await this.ledger.lines(tx, restaurantId, checkId);
      const payments = await this.payments.listForCheck(tx, restaurantId, checkId);
      const problem = checkPayment(billState(lines, standing(payments)), lines, input);
      if (problem) throw refusal(problem);

      const tenderedKurus = input.tenderedKurus ?? null;
      const paymentId = await this.payments.create(tx, {
        restaurantId,
        checkId,
        takenById: userId,
        idempotencyKey,
        method: input.method,
        amountKurus: input.amountKurus,
        tenderedKurus,
        allocations: input.allocations,
      });
      await this.ledger.bumpVersion(tx, restaurantId, checkId);
      record({ type: "PAYMENT_RECORDED", tableId: locked.tableId, payload: { checkId, paymentId } });
      return this.result(tx, restaurantId, checkId, paymentId, tenderedKurus, input.amountKurus);
    });
  }

  // Undo: the payment stays, marked as undone. Only while the table is open; after that the
  // money has left the desk and giving it back is a refund, which is another matter.
  async voidPayment(restaurantId: string, paymentId: string, userId: string): Promise<Bill> {
    return this.events.transaction(restaurantId, async (tx, record) => {
      const payment = await this.payments.findCheckId(tx, restaurantId, paymentId);
      if (!payment) throw new NotFoundException();
      const locked = await this.ledger.lockOpen(tx, restaurantId, payment.checkId);
      if (!locked) throw new ConflictException("Kapanmış bir masanın ödemesi geri alınamaz.");
      if (!(await this.payments.void(tx, restaurantId, paymentId, userId))) {
        throw new ConflictException("Bu ödeme zaten geri alınmış.");
      }
      await this.ledger.bumpVersion(tx, restaurantId, payment.checkId);
      record({ type: "PAYMENT_VOIDED", tableId: locked.tableId, payload: { checkId: payment.checkId, paymentId } });
      return this.readLocked(tx, restaurantId, payment.checkId);
    });
  }

  // Paid in full, and (ordering's rule) nothing still on its way from the kitchen
  async close(restaurantId: string, checkId: string): Promise<void> {
    await this.events.transaction(restaurantId, async (tx, record) => {
      const locked = await this.ledger.lockOpen(tx, restaurantId, checkId);
      if (!locked) throw new NotFoundException();
      // Unserved first: an item may still be cancelled, which changes what is owed
      await this.ledger.assertAllServed(tx, restaurantId, checkId);
      const lines = await this.ledger.lines(tx, restaurantId, checkId);
      const payments = await this.payments.listForCheck(tx, restaurantId, checkId);
      const { remainingKurus } = billState(lines, standing(payments));
      if (remainingKurus > 0) throw new ConflictException("Hesabın tamamı ödenmeden masa kapatılamaz.");
      if (remainingKurus < 0) {
        throw new ConflictException("Hesaptan fazla ödeme var (ödenmiş bir ürün iptal edilmiş). Önce o ödemeyi geri alın.");
      }
      await this.ledger.close(tx, restaurantId, checkId);
      record({ type: "CHECK_CLOSED", tableId: locked.tableId, payload: { checkId } });
    });
  }

  private async read(tx: Prisma.TransactionClient, restaurantId: string, check: Parameters<typeof toBill>[0]) {
    const [lines, payments] = await Promise.all([
      this.ledger.lines(tx, restaurantId, check.id),
      this.payments.listForCheck(tx, restaurantId, check.id),
    ]);
    return toBill(check, lines, payments);
  }

  // Inside a write: the check is ours (locked), so it is still open and its version is final
  private async readLocked(tx: Prisma.TransactionClient, restaurantId: string, checkId: string): Promise<Bill> {
    const check = await this.ledger.findOpen(tx, restaurantId, checkId);
    if (!check) throw new Error("A locked check is no longer open");
    return this.read(tx, restaurantId, check);
  }

  private async result(
    tx: Prisma.TransactionClient,
    restaurantId: string,
    checkId: string,
    paymentId: string,
    tenderedKurus: number | null,
    amountKurus: number,
  ): Promise<PaymentResult> {
    return paymentResultSchema.parse({
      paymentId,
      changeKurus: tenderedKurus === null ? null : tenderedKurus - amountKurus,
      bill: await this.readLocked(tx, restaurantId, checkId),
    });
  }
}

// Turkish for the desk. Malformed requests are 400; the rest depend on the bill as it is now.
function refusal(problem: PaymentProblem): HttpException {
  switch (problem) {
    case "NOTHING_TO_PAY":
      return new BadRequestException("Ödenecek bir tutar girin.");
    case "MORE_THAN_REMAINING":
      return new ConflictException("Bu tutar masanın kalan hesabından fazla.");
    case "UNKNOWN_LINE":
      return new ConflictException("Seçilen ürünlerden biri bu hesapta yok ya da iptal edilmiş.");
    case "MORE_THAN_LINE":
      return new ConflictException("Seçilen ürünün bir kısmı zaten ödenmiş.");
    case "SHARE_INVALID":
      return new BadRequestException("Pay tutarı ürünün fiyatıyla uyuşmuyor.");
    case "AMOUNT_NOT_ALLOCATIONS":
      return new BadRequestException("Tutar seçilen ürünlerin toplamıyla aynı olmalı.");
  }
}
