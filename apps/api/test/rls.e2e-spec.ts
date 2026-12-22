import { randomUUID } from "node:crypto";
import type { INestApplication } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PrismaService } from "../src/shared/prisma/prisma.service";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, resetDatabase } from "./helpers";

// The smallest complete order: table, open check, admitted phone, one item
async function createAcceptedOrder(db: SystemPrismaService, restaurantId: string) {
  const category = await db.category.create({ data: { restaurantId, name: "c" } });
  const item = await db.menuItem.create({
    data: { restaurantId, categoryId: category.id, name: "i", priceKurus: 100, vatRate: 10, station: "HOT" },
  });
  const table = await db.table.create({ data: { restaurantId, name: "Masa 1", code: "same-code" } });
  const check = await db.check.create({ data: { restaurantId, tableId: table.id, joinCode: "0427" } });
  const session = await db.guestSession.create({
    data: { restaurantId, tableId: table.id, checkId: check.id, tokenHash: "same-hash" },
  });
  const order = await db.order.create({
    data: {
      restaurantId,
      tableId: table.id,
      checkId: check.id,
      guestSessionId: session.id,
      idempotencyKey: randomUUID(),
      status: "ACCEPTED",
      decidedAt: new Date(),
    },
  });
  const line = await db.orderItem.create({
    data: {
      restaurantId,
      orderId: order.id,
      menuItemId: item.id,
      name: "i",
      unitPriceKurus: 100,
      vatRate: 10,
      station: "HOT",
      quantity: 1,
      position: 0,
    },
  });
  return { checkId: check.id, orderItemId: line.id };
}

// Row-level security, checked against the real database through the API's own client
describe("row-level security", () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let a: { id: string; userId: string };
  let b: { id: string; userId: string };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  // Two restaurants with one owner each, created from outside the API's tenant scope
  beforeEach(async () => {
    await resetDatabase();
    const system = app.get(SystemPrismaService);
    const create = async (slug: string) => {
      const restaurant = await system.restaurant.create({ data: { name: slug, slug } });
      const user = await system.user.create({ data: { name: slug, email: `${slug}@example.com`, passwordHash: "x" } });
      await system.membership.create({ data: { restaurantId: restaurant.id, userId: user.id, role: "OWNER" } });
      return { id: restaurant.id, userId: user.id };
    };
    a = await create("a");
    b = await create("b");
  });

  it("connects as a role that can't skip the policies", async () => {
    const [role] = await prisma.$queryRaw<{ name: string; rolsuper: boolean; rolbypassrls: boolean }[]>`
      SELECT rolname AS name, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`;
    expect(role).toEqual({ name: "masa_app", rolsuper: false, rolbypassrls: false });
  });

  it("shows only the current restaurant's rows", async () => {
    const tenant = prisma.forTenant(a.id);
    expect((await tenant.restaurant.findMany()).map((r) => r.id)).toEqual([a.id]);
    expect((await tenant.membership.findMany()).map((m) => m.restaurantId)).toEqual([a.id]);
  });

  it("shows nothing when no restaurant is set (fails closed)", async () => {
    expect(await prisma.restaurant.findMany()).toEqual([]);
    expect(await prisma.membership.count()).toBe(0);
  });

  it("can't change another restaurant's rows", async () => {
    const { count } = await prisma.forTenant(a.id).restaurant.updateMany({ where: { id: b.id }, data: { name: "hacked" } });
    expect(count).toBe(0);
    const untouched = await app.get(SystemPrismaService).restaurant.findUniqueOrThrow({ where: { id: b.id } });
    expect(untouched.name).toBe("b");
  });

  it("can't write rows into another restaurant", async () => {
    await expect(
      prisma.forTenant(a.id).membership.create({ data: { restaurantId: b.id, userId: a.userId, role: "WAITER" } }),
    ).rejects.toThrow(/row-level security/);
  });

  // One check per tenant table added after the first RLS migration (see CLAUDE.md)
  it("isolates the menu tables", async () => {
    const system = app.get(SystemPrismaService);
    for (const restaurant of [a, b]) {
      const category = await system.category.create({ data: { restaurantId: restaurant.id, name: "c" } });
      const item = await system.menuItem.create({
        data: { restaurantId: restaurant.id, categoryId: category.id, name: "i", priceKurus: 100, vatRate: 10, station: "HOT" },
      });
      await system.priceHistory.create({ data: { restaurantId: restaurant.id, menuItemId: item.id, priceKurus: 100 } });
    }
    const tenant = prisma.forTenant(a.id);
    for (const rows of [await tenant.category.findMany(), await tenant.menuItem.findMany(), await tenant.priceHistory.findMany()]) {
      expect(rows.map((r) => r.restaurantId)).toEqual([a.id]);
    }
  });

  // Foreign key checks ignore RLS, so the composite (categoryId, restaurantId) key is what
  // stops an item from pointing at another restaurant's category, even for masa_system
  it("won't link an item to another restaurant's category", async () => {
    const system = app.get(SystemPrismaService);
    const categoryOfB = await system.category.create({ data: { restaurantId: b.id, name: "c" } });
    await expect(
      system.menuItem.create({
        data: { restaurantId: a.id, categoryId: categoryOfB.id, name: "i", priceKurus: 100, vatRate: 10, station: "HOT" },
      }),
    ).rejects.toThrow(/Foreign key constraint/);
  });

  it("isolates the modifier tables", async () => {
    const system = app.get(SystemPrismaService);
    for (const restaurant of [a, b]) {
      const category = await system.category.create({ data: { restaurantId: restaurant.id, name: "c" } });
      const item = await system.menuItem.create({
        data: { restaurantId: restaurant.id, categoryId: category.id, name: "i", priceKurus: 100, vatRate: 10, station: "HOT" },
      });
      const group = await system.modifierGroup.create({ data: { restaurantId: restaurant.id, name: "g" } });
      await system.modifier.create({ data: { restaurantId: restaurant.id, groupId: group.id, name: "m" } });
      await system.menuItemModifierGroup.create({
        data: { restaurantId: restaurant.id, menuItemId: item.id, groupId: group.id },
      });
    }
    const tenant = prisma.forTenant(a.id);
    for (const rows of [
      await tenant.modifierGroup.findMany(),
      await tenant.modifier.findMany(),
      await tenant.menuItemModifierGroup.findMany(),
    ]) {
      expect(rows.map((r) => r.restaurantId)).toEqual([a.id]);
    }
  });

  // Same composite-key guard on the join table: an item can't offer another restaurant's group
  it("won't attach another restaurant's modifier group to an item", async () => {
    const system = app.get(SystemPrismaService);
    const category = await system.category.create({ data: { restaurantId: a.id, name: "c" } });
    const itemOfA = await system.menuItem.create({
      data: { restaurantId: a.id, categoryId: category.id, name: "i", priceKurus: 100, vatRate: 10, station: "HOT" },
    });
    const groupOfB = await system.modifierGroup.create({ data: { restaurantId: b.id, name: "g" } });
    await expect(
      system.menuItemModifierGroup.create({ data: { restaurantId: a.id, menuItemId: itemOfA.id, groupId: groupOfB.id } }),
    ).rejects.toThrow(/Foreign key constraint/);
  });

  it("isolates the tables", async () => {
    const system = app.get(SystemPrismaService);
    // The same name and code in both: uniqueness is per restaurant
    for (const restaurant of [a, b]) {
      await system.table.create({ data: { restaurantId: restaurant.id, name: "Masa 1", code: "same-code" } });
    }
    expect((await prisma.forTenant(a.id).table.findMany()).map((t) => t.restaurantId)).toEqual([a.id]);
  });

  it("isolates the areas, and keeps tables out of another restaurant's area", async () => {
    const system = app.get(SystemPrismaService);
    const areaOfA = await system.area.create({ data: { restaurantId: a.id, name: "Salon" } });
    await system.area.create({ data: { restaurantId: b.id, name: "Salon" } });
    expect((await prisma.forTenant(a.id).area.findMany()).map((area) => area.restaurantId)).toEqual([a.id]);
    // Composite foreign key: restaurant B's table can't point at restaurant A's area
    await expect(
      system.table.create({ data: { restaurantId: b.id, name: "Masa 1", code: "b-code", areaId: areaOfA.id } }),
    ).rejects.toThrow(/Foreign key constraint/);
  });

  it("isolates the ordering tables", async () => {
    const system = app.get(SystemPrismaService);
    for (const { id: restaurantId } of [a, b]) await createAcceptedOrder(system, restaurantId);
    const tenant = prisma.forTenant(a.id);
    for (const rows of [
      await tenant.check.findMany(),
      await tenant.guestSession.findMany(),
      await tenant.order.findMany(),
      await tenant.orderItem.findMany(),
    ]) {
      expect(rows.map((r) => r.restaurantId)).toEqual([a.id]);
    }
  });

  it("isolates the waiter calls", async () => {
    const system = app.get(SystemPrismaService);
    for (const { id: restaurantId } of [a, b]) {
      await createAcceptedOrder(system, restaurantId);
      const session = await system.guestSession.findFirstOrThrow({ where: { restaurantId } });
      await system.waiterCall.create({
        data: { restaurantId, tableId: session.tableId, guestSessionId: session.id, reason: "WAITER" },
      });
    }
    const rows = await prisma.forTenant(a.id).waiterCall.findMany();
    expect(rows.map((r) => r.restaurantId)).toEqual([a.id]);
  });

  it("isolates the payment tables", async () => {
    const system = app.get(SystemPrismaService);
    for (const { id: restaurantId } of [a, b]) {
      const { checkId, orderItemId } = await createAcceptedOrder(system, restaurantId);
      const payment = await system.payment.create({
        data: {
          restaurantId,
          checkId,
          method: "CASH",
          amountKurus: 100,
          idempotencyKey: randomUUID(),
        },
      });
      await system.paymentAllocation.create({
        data: { restaurantId, paymentId: payment.id, orderItemId, amountKurus: 100, count: 1 },
      });
    }
    const tenant = prisma.forTenant(a.id);
    for (const rows of [await tenant.payment.findMany(), await tenant.paymentAllocation.findMany()]) {
      expect(rows.map((r) => r.restaurantId)).toEqual([a.id]);
    }
  });

  // Global like User, so no policy: the app role simply has no access; only the system role uses it
  it("keeps password reset tokens away from the app role", async () => {
    await expect(prisma.$queryRaw`SELECT 1 FROM "PasswordResetToken"`).rejects.toThrow(/permission denied/);
  });

  it("isolates the event tables", async () => {
    const system = app.get(SystemPrismaService);
    for (const { id: restaurantId } of [a, b]) {
      await system.eventCounter.create({ data: { restaurantId, lastSeq: 1 } });
      await system.event.create({ data: { restaurantId, seq: 1, type: "CHECK_OPENED", payload: {} } });
    }
    const tenant = prisma.forTenant(a.id);
    for (const rows of [await tenant.event.findMany(), await tenant.eventCounter.findMany()]) {
      expect(rows.map((r) => r.restaurantId)).toEqual([a.id]);
    }
  });

  it("isolates the kitchen tablet tables", async () => {
    const system = app.get(SystemPrismaService);
    const expiresAt = new Date(Date.now() + 60_000);
    for (const { id: restaurantId, userId } of [a, b]) {
      await system.device.create({ data: { restaurantId, name: "Mutfak", tokenHash: `token-${restaurantId}`, expiresAt } });
      await system.devicePairing.create({
        data: { restaurantId, name: "Mutfak", codeHash: `code-${restaurantId}`, expiresAt, createdById: userId },
      });
    }
    const tenant = prisma.forTenant(a.id);
    for (const rows of [await tenant.device.findMany(), await tenant.devicePairing.findMany()]) {
      expect(rows.map((r) => r.restaurantId)).toEqual([a.id]);
    }
  });

  it("scopes interactive transactions with tenantTransaction", async () => {
    const seen = await prisma.tenantTransaction(a.id, async (tx) => {
      await tx.restaurant.update({ where: { id: a.id }, data: { name: "a2" } });
      return tx.restaurant.findMany();
    });
    expect(seen.map((r) => [r.id, r.name])).toEqual([[a.id, "a2"]]);
  });

  // set_config(..., true) is transaction-local: pooled connections must not leak a tenant
  it("keeps concurrent requests for different restaurants apart", async () => {
    const ids = Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? a.id : b.id));
    const results = await Promise.all(ids.map((id) => prisma.forTenant(id).restaurant.findMany()));
    results.forEach((rows, i) => expect(rows.map((r) => r.id)).toEqual([ids[i]]));
    // And nothing is left behind on the connections afterwards
    expect(await prisma.restaurant.findMany()).toEqual([]);
  });
});
