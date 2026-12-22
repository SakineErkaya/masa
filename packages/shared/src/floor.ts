import { z } from "zod";
import type { Role } from "./auth.js";

// What a guest learns from the code in the table's QR: which table this is, nothing else
export const publicTableSchema = z.object({ name: z.string() });

export type PublicTable = z.infer<typeof publicTableSchema>;

// For staff: every active table, in floor order
export const tablesSchema = z.object({ tables: z.array(z.object({ id: z.uuid(), name: z.string() })) });
export type Tables = z.infer<typeof tablesSchema>;

// Who may change areas, tables and the floor plan. Everyone else may still look at it.
export const FLOOR_EDITORS = ["OWNER", "MANAGER"] as const satisfies readonly Role[];
export const canEditFloor = (role: Role) => (FLOOR_EDITORS as readonly Role[]).includes(role);

// The plan is a grid of cells, not pixels: it scales to any screen and keeps tables aligned.
// The same limits are CHECK constraints in the database (see the add_floor_plan migration).
export const GRID_COLUMNS = 24;
export const GRID_ROWS = 16;
export const MAX_TABLE_CELLS = 6; // widest or tallest a table can be
export const MAX_SEATS = 30;

// Must match the enum in apps/api/prisma/schema.prisma
export const tableShapeSchema = z.enum(["RECT", "ROUND"]);
export type TableShape = z.infer<typeof tableShapeSchema>;

const nameSchema = z.string().trim().min(1, "Ad girin").max(40);
const seatsSchema = z.number().int().min(1).max(MAX_SEATS);

export const createAreaSchema = z.object({ name: nameSchema });
export const updateAreaSchema = createAreaSchema;
export type CreateAreaInput = z.infer<typeof createAreaSchema>;
export type UpdateAreaInput = z.infer<typeof updateAreaSchema>;

// A new table starts off the plan; it is placed with the layout endpoint
export const createTableSchema = z.object({
  name: nameSchema,
  seats: seatsSchema.default(4),
  areaId: z.uuid().nullish(),
});
export const updateTableSchema = z.object({ name: nameSchema, seats: seatsSchema }).partial();
export type CreateTableInput = z.infer<typeof createTableSchema>;
export type UpdateTableInput = z.infer<typeof updateTableSchema>;

const cellSchema = z.number().int().min(0);
const spanSchema = z.number().int().min(1).max(MAX_TABLE_CELLS);

export const placementSchema = z.object({
  id: z.uuid(),
  x: cellSchema,
  y: cellSchema,
  w: spanSchema,
  h: spanSchema,
  shape: tableShapeSchema,
});
export type Placement = z.infer<typeof placementSchema>;

// The whole plan of one area. Tables of the area left out of the list go back off the plan;
// a table from another area moves here.
export const saveLayoutSchema = z.object({ tables: z.array(placementSchema).max(200) });
export type SaveLayoutInput = z.infer<typeof saveLayoutSchema>;

export const floorAreaSchema = z.object({ id: z.uuid(), name: z.string() });
export const floorTableSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  seats: z.number().int(),
  areaId: z.uuid().nullable(),
  shape: tableShapeSchema,
  // Null while the table is not on the plan
  x: z.number().int().nullable(),
  y: z.number().int().nullable(),
  w: z.number().int(),
  h: z.number().int(),
});
export const floorSchema = z.object({ areas: z.array(floorAreaSchema), tables: z.array(floorTableSchema) });
export type FloorArea = z.infer<typeof floorAreaSchema>;
export type FloorTable = z.infer<typeof floorTableSchema>;
export type Floor = z.infer<typeof floorSchema>;

// Only for printing QR codes, and only for editors. A table's QR opens /m/<slug>/<code>.
export const tableCodesSchema = z.object({
  slug: z.string(),
  codes: z.array(z.object({ id: z.uuid(), code: z.string() })),
});
export type TableCodes = z.infer<typeof tableCodesSchema>;
