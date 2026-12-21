import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { Role } from "@repo/shared/auth";
import {
  canSetItemStatus,
  checkSchema,
  staffOrdersSchema,
  type Check,
  type SetItemStatusInput,
  type StaffOrders,
} from "@repo/shared/ordering";
import { EventsService } from "../../../shared/events/events.service";
import { PrismaService } from "../../../shared/prisma/prisma.service";
import { TablesService } from "../../floor/tables.service";
import { canMove, stampsFor, statesBefore } from "../domain/item-status";
import { CheckRepository } from "../infrastructure/check-repository";
import { orderFields, toOrderView } from "../infrastructure/order-view";

const checkFields = { id: true, tableId: true, joinCode: true, openedAt: true } as const;

// What staff do with orders and tables: see them, approve, reject, open, close
@Injectable()
export class StaffOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService,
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
      now: new Date().toISOString(),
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
    await this.events.transaction(restaurantId, async (tx, record) => {
      const check = await this.checks.openOrLock(tx, restaurantId, order.tableId, userId);
      // Only if still waiting: a colleague may have decided a moment ago. Throwing rolls
      // everything back, including a check opened just above.
      const { count } = await tx.order.updateMany({
        where: { id: orderId, restaurantId, status: "PENDING" },
        data: { status: "ACCEPTED", checkId: check.id, decidedAt: new Date() },
      });
      if (count === 0) throw alreadyDecided();
      await tx.guestSession.update({ where: { id: order.guestSessionId }, data: { checkId: check.id } });
      if (check.isNew) record({ type: "CHECK_OPENED", tableId: order.tableId, payload: { checkId: check.id } });
      record({ type: "ORDER_ACCEPTED", tableId: order.tableId, payload: { orderId, checkId: check.id } });
    });
  }

  async reject(restaurantId: string, orderId: string): Promise<void> {
    const { tableId } = await this.findOrder(restaurantId, orderId);
    await this.events.transaction(restaurantId, async (tx, record) => {
      const { count } = await tx.order.updateMany({
        where: { id: orderId, restaurantId, status: "PENDING" },
        data: { status: "REJECTED", decidedAt: new Date() },
      });
      if (count === 0) throw alreadyDecided();
      record({ type: "ORDER_REJECTED", tableId, payload: { orderId } });
    });
  }

  // All or nothing. The condition is part of the UPDATE itself, so when two people tap the same
  // button only one of them moves the items; the other one hears about it instead of skipping a step.
  // With `from`, only items in that state move: the only way back (READY to FIRED) needs it.
  async setItemStatus(restaurantId: string, role: Role, { itemIds, status, from }: SetItemStatusInput): Promise<void> {
    if (!canSetItemStatus(role, status)) throw new ForbiddenException();
    if (from && !canMove(from, status)) throw new BadRequestException("Bu ürün bu duruma geçemez.");
    await this.events.transaction(restaurantId, async (tx, record) => {
      const { count } = await tx.orderItem.updateMany({
        where: {
          id: { in: itemIds },
          restaurantId,
          status: { in: from ? [from] : statesBefore(status) },
          // Nothing is cooked for an order nobody approved, and a closed bill doesn't change
          order: { check: { status: "OPEN" } },
        },
        data: { status, ...stampsFor(status, new Date()) },
      });
      if (count !== itemIds.length) {
        throw new ConflictException("Sipariş bu arada değişti. Güncel hâline bakıp tekrar deneyin.");
      }
      // One tap may move items of several tables; each table's guests hear only about theirs
      const items = await tx.orderItem.findMany({
        where: { id: { in: itemIds }, restaurantId },
        select: { id: true, order: { select: { tableId: true } } },
      });
      for (const [tableId, ids] of groupIds(items, (item) => item.order.tableId)) {
        record({ type: "ITEMS_STATUS_CHANGED", tableId, payload: { itemIds: ids, status } });
      }
    });
  }

  // For seating guests: staff read the code out and no order needs approval.
  // Opening an open table returns the check it already has.
  async openCheck(restaurantId: string, tableId: string, userId: string): Promise<Check> {
    const table = await this.tables.findActive(restaurantId, tableId);
    const check = await this.events.transaction(restaurantId, async (tx, record) => {
      const { id, isNew } = await this.checks.openOrLock(tx, restaurantId, tableId, userId);
      if (isNew) record({ type: "CHECK_OPENED", tableId, payload: { checkId: id } });
      return tx.check.findUniqueOrThrow({ where: { id }, select: checkFields });
    });
    return checkSchema.parse({ ...check, openedAt: check.openedAt.toISOString(), tableName: table.name });
  }

  // Ends the sitting: the code and every phone's admission stop working with it
  async closeCheck(restaurantId: string, checkId: string): Promise<void> {
    const found = await this.prisma
      .forTenant(restaurantId)
      .check.findFirst({ where: { id: checkId, restaurantId, status: "OPEN" }, select: { tableId: true } });
    if (!found) throw new NotFoundException();
    await this.events.transaction(restaurantId, async (tx, record) => {
      // Locked, so no order can slip in between counting and closing
      const check = await this.checks.lockOpen(tx, restaurantId, found.tableId);
      if (check?.id !== checkId) throw new NotFoundException();
      const unserved = await tx.orderItem.count({
        where: { restaurantId, order: { checkId }, status: { in: ["NEW", "FIRED", "READY"] } },
      });
      if (unserved > 0) {
        throw new ConflictException(`Masada servis edilmemiş ${unserved} ürün var. Önce servis edin veya iptal ettirin.`);
      }
      await tx.check.update({ where: { id: checkId }, data: { status: "CLOSED", closedAt: new Date() } });
      record({ type: "CHECK_CLOSED", tableId: found.tableId, payload: { checkId } });
    });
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

// Ids grouped by a key, in the order they first appear
function groupIds<T extends { id: string }>(rows: T[], keyOf: (row: T) => string): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const row of rows) {
    const key = keyOf(row);
    groups.set(key, [...(groups.get(key) ?? []), row.id]);
  }
  return groups;
}
