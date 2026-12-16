import "server-only";
import { publicMenuSchema, type PublicMenu } from "@repo/shared/menu";
import { cache } from "react";
import { ApiError } from "@/shared/api";
import { publicApiFetch } from "@/shared/api/index.server";

// null: no restaurant at this address. cache(): the page and its title share one request.
export const getPublicMenu = cache(async (slug: string): Promise<PublicMenu | null> => {
  try {
    return await publicApiFetch(`/public/restaurants/${encodeURIComponent(slug)}/menu`, publicMenuSchema);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
});
