import "server-only";
import { publicTableSchema, type PublicTable } from "@repo/shared/floor";
import { ApiError } from "@/shared/api";
import { publicApiFetch } from "@/shared/api/index.server";

// null: this code belongs to no table (any more), e.g. the QR was replaced
export async function getPublicTable(slug: string, code: string): Promise<PublicTable | null> {
  try {
    return await publicApiFetch(
      `/public/restaurants/${encodeURIComponent(slug)}/tables/${encodeURIComponent(code)}`,
      publicTableSchema,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}
