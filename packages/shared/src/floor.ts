import { z } from "zod";

// What a guest learns from the code in the table's QR: which table this is, nothing else
export const publicTableSchema = z.object({ name: z.string() });

export type PublicTable = z.infer<typeof publicTableSchema>;

// For staff: every active table, in floor order
export const tablesSchema = z.object({ tables: z.array(z.object({ id: z.uuid(), name: z.string() })) });
export type Tables = z.infer<typeof tablesSchema>;
