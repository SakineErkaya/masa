import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { checkSchema, staffOrdersSchema, type Check, type StaffOrders } from "@repo/shared/ordering";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { TablesService } from "../../floor/tables.service";
import { CheckRepository } from "../infrastructure/check-repository";
import { orderFields, toOrderView } from "../infrastructure/order-view";

const checkFields = { id: true, tableId: true, joinCode: true, openedAt: true } as const;

// What staff do with orders and tables: see them, approve, reject, open, close
@Injectable()
export class StaffOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tables: TablesService,
    private readonly checks: CheckRepository,
  ) {}

  // Everything going on now: open tables, orders waiting for approval, orders of open checks
  async list(restaurantId: string): Promise<StaffOrders> {
    const db = this.prisma.forTenant(restaurantId);
    const [checks, orders] = await Promise.all([
      db.check.findMany({ where: { restaurantId, status: "OPEN" }, orderBy: { openedAt: "asc" }, select: checkFields }),
      db.order.findMany({
        where: { restaurantId, OR: [{ status: "PENDING" }, { check: { status: "OPEN" } }] },
        // Oldest first: the longest wait is on top
        orderBy: { createdAt: "asc" },
        select: orderFields,
      }),
    ]);
    const names = await this.tables.namesById(restaurantId, [...checks, ...orders].map((row) => row.tableId));
    const tableName = (tableId: string) => names.get(tableId) ?? "";
    return staffOrdersSchema.parse({
      checks: checks.map((check) => ({
        ...check,
        openedAt: check.openedAt.toISOString(),
        tableName: tableName(check.tableId),
      })),
      orders: orders.map((order) => ({
        ...toOrderView(order),
        tableId: order.tableId,
        tableName: tableName(order.tableId),
      })),
    });
  }

  // Approving the first order opens the table; the phone that sent it is admitted from now on
  async accept(restaurantId: string, orderId: string, userId: string): Promise<void> {
    const order = await this.findOrder(restaurantId, orderId);
    await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const check = await this.checks.openOrLock(tx, restaurantId, order.tableId, userId);
      // Only if still waiting: a colleague may have decided a moment ago. Throwing rolls
      // everything back, including a check opened just above.
      const { count } = await tx.order.updateMany({
        where: { id: orderId, restaurantId, status: "PENDING" },
        data: { status: "ACCEPTED", checkId: check.id, decidedAt: new Date() },
      });
      if (count === 0) throw alreadyDecided();
      await tx.guestSession.update({ where: { id: order.guestSessionId }, data: { checkId: check.id } });
    });
  }

  async reject(restaurantId: string, orderId: string): Promise<void> {
    await this.findOrder(restaurantId, orderId);
    const { count } = await this.prisma.forTenant(restaurantId).order.updateMany({
      where: { id: orderId, restaurantId, status: "PENDING" },
      data: { status: "REJECTED", decidedAt: new Date() },
    });
    if (count === 0) throw alreadyDecided();
  }

  // For seating guests: staff read the code out and no order needs approval.
  // Opening an open table returns the check it already has.
  async openCheck(restaurantId: string, tableId: string, userId: string): Promise<Check> {
    const table = await this.tables.findActive(restaurantId, tableId);
    const check = await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const { id } = await this.checks.openOrLock(tx, restaurantId, tableId, userId);
      return tx.check.findUniqueOrThrow({ where: { id }, select: checkFields });
    });
    return checkSchema.parse({ ...check, openedAt: check.openedAt.toISOString(), tableName: table.name });
  }

  // Ends the sitting: the code and every phone's admission stop working with it
  async closeCheck(restaurantId: string, checkId: string): Promise<void> {
    const { count } = await this.prisma.forTenant(restaurantId).check.updateMany({
      where: { id: checkId, restaurantId, status: "OPEN" },
      data: { status: "CLOSED", closedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException();
  }

  private async findOrder(restaurantId: string, id: string) {
    const order = await this.prisma.forTenant(restaurantId).order.findFirst({
      where: { id, restaurantId },
      select: { tableId: true, guestSessionId: true },
    });
    if (!order) throw new NotFoundException();
    return order;
  }
}

const alreadyDecided = () => new ConflictException("Bu sipariş için zaten karar verilmiş.");
