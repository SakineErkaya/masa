import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type {
  CreateAreaInput,
  CreateTableInput,
  Floor,
  SaveLayoutInput,
  TableCodes,
  UpdateAreaInput,
  UpdateTableInput,
} from "@repo/shared/floor";
import type { Prisma } from "../../generated/prisma/client";
import { isNotFound, isUniqueViolation } from "../../shared/prisma/errors";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { RestaurantsService } from "../tenancy/restaurants.service";
import { layoutProblem } from "./domain/layout";
import { newTableCode } from "./domain/table-code";
import { TableUsage } from "./table-usage";

const areaFields = { id: true, name: true } as const;
const tableFields = { id: true, name: true, seats: true, areaId: true, shape: true, x: true, y: true, w: true, h: true } as const;

const TAKEN_AREA = "Bu adla bir bölüm zaten var.";
const TAKEN_TABLE = "Bu adla bir masa zaten var.";

// Areas, tables and the floor plan, for the panel. CRUD module: controller -> service -> Prisma.
@Injectable()
export class FloorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usage: TableUsage,
    private readonly restaurants: RestaurantsService,
  ) {}

  async getFloor(restaurantId: string): Promise<Floor> {
    const db = this.prisma.forTenant(restaurantId);
    const [areas, tables] = await Promise.all([
      db.area.findMany({
        where: { restaurantId, archivedAt: null },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: areaFields,
      }),
      db.table.findMany({
        where: { restaurantId, archivedAt: null },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: tableFields,
      }),
    ]);
    return { areas, tables };
  }

  async createArea(restaurantId: string, input: CreateAreaInput) {
    const db = this.prisma.forTenant(restaurantId);
    const position = await db.area.count({ where: { restaurantId, archivedAt: null } });
    return uniqueName(TAKEN_AREA, () =>
      db.area.create({ data: { restaurantId, name: input.name, position }, select: areaFields }),
    );
  }

  async updateArea(restaurantId: string, id: string, input: UpdateAreaInput) {
    return uniqueName(TAKEN_AREA, () =>
      this.prisma.forTenant(restaurantId).area.update({
        where: { id, restaurantId, archivedAt: null },
        data: input,
        select: areaFields,
      }),
    );
  }

  // Refused while tables remain, like a category with items: nothing leaves the floor by accident
  async archiveArea(restaurantId: string, id: string) {
    await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      await lockArea(tx, restaurantId, id);
      const tables = await tx.table.count({ where: { restaurantId, areaId: id, archivedAt: null } });
      if (tables > 0) throw new ConflictException(`Bölümde ${tables} masa var; önce masaları taşıyın veya kaldırın.`);
      await tx.area.update({ where: { id }, data: { archivedAt: new Date() } });
    });
  }

  async createTable(restaurantId: string, input: CreateTableInput) {
    return this.prisma.tenantTransaction(restaurantId, async (tx) => {
      if (input.areaId) await lockArea(tx, restaurantId, input.areaId);
      const position = await tx.table.count({ where: { restaurantId, archivedAt: null } });
      return uniqueName(TAKEN_TABLE, () =>
        tx.table.create({
          data: {
            restaurantId,
            name: input.name,
            seats: input.seats,
            areaId: input.areaId ?? null,
            code: newTableCode(),
            position,
          },
          select: tableFields,
        }),
      );
    });
  }

  async updateTable(restaurantId: string, id: string, input: UpdateTableInput) {
    return uniqueName(TAKEN_TABLE, () =>
      this.prisma.forTenant(restaurantId).table.update({
        where: { id, restaurantId, archivedAt: null },
        data: input,
        select: tableFields,
      }),
    );
  }

  // Archived, not deleted: past checks keep pointing at it. Its QR stops working at once.
  // Refused while another module still uses the table (an open check).
  async archiveTable(restaurantId: string, id: string) {
    await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      const table = await tx.table.findFirst({ where: { id, restaurantId, archivedAt: null }, select: { id: true } });
      if (!table) throw new NotFoundException();
      const reason = await this.usage.reasonNotToArchive(tx, restaurantId, id);
      if (reason) throw new ConflictException(reason);
      await tx.table.update({ where: { id }, data: { archivedAt: new Date(), x: null, y: null } });
    });
  }

  // For a lost or copied QR: the old code stops working, the table needs a new printout
  async replaceCode(restaurantId: string, id: string): Promise<{ code: string }> {
    try {
      return await this.prisma.forTenant(restaurantId).table.update({
        where: { id, restaurantId, archivedAt: null },
        data: { code: newTableCode() },
        select: { code: true },
      });
    } catch (error) {
      if (isNotFound(error)) throw new NotFoundException();
      throw error;
    }
  }

  async codes(restaurantId: string): Promise<TableCodes> {
    const [{ slug }, codes] = await Promise.all([
      this.restaurants.findCurrent(restaurantId),
      this.prisma.forTenant(restaurantId).table.findMany({
        where: { restaurantId, archivedAt: null },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: { id: true, code: true },
      }),
    ]);
    return { slug, codes };
  }

  // Saves one area's whole plan. The area row is locked first, so two editors saving the same
  // area run one after the other and the overlap check below always sees the final state.
  // The database refuses overlaps too (Table_no_overlap), as the last line of defence.
  async saveLayout(restaurantId: string, areaId: string, input: SaveLayoutInput): Promise<Floor> {
    await this.prisma.tenantTransaction(restaurantId, async (tx) => {
      await lockArea(tx, restaurantId, areaId);

      const problem = layoutProblem(input.tables);
      if (problem?.kind === "DUPLICATE") throw new BadRequestException("Aynı masa planda iki kez var.");
      if (problem?.kind === "OUTSIDE_GRID") throw new BadRequestException("Masa planın dışına taşıyor.");
      if (problem?.kind === "OVERLAP") throw new BadRequestException("İki masa üst üste geliyor.");

      const ids = input.tables.map((table) => table.id);
      const found = await tx.table.count({ where: { restaurantId, id: { in: ids }, archivedAt: null } });
      if (found !== ids.length) throw new NotFoundException("Masalardan biri bulunamadı.");

      // Tables of this area left out of the plan go off it, but stay in the area's list
      await tx.table.updateMany({
        where: { restaurantId, areaId, archivedAt: null, id: { notIn: ids } },
        data: { x: null, y: null },
      });
      for (const { id, ...place } of input.tables) {
        await tx.table.update({ where: { id }, data: { areaId, ...place } });
      }
    });
    return this.getFloor(restaurantId);
  }
}

// Row lock on an active area of this restaurant, or 404
async function lockArea(tx: Prisma.TransactionClient, restaurantId: string, areaId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Area"
    WHERE "id" = ${areaId}::uuid AND "restaurantId" = ${restaurantId}::uuid AND "archivedAt" IS NULL
    FOR UPDATE`;
  if (rows.length === 0) throw new NotFoundException("Bölüm bulunamadı.");
}

// Names are unique among active rows (partial unique indexes): a clash is a 409, a missing row a 404
async function uniqueName<T>(message: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isUniqueViolation(error)) throw new ConflictException(message);
    if (isNotFound(error)) throw new NotFoundException();
    throw error;
  }
}
