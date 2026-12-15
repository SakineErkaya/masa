import "server-only";
import { authProfileSchema, type AuthProfile } from "@repo/shared/auth";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ApiError } from "@/shared/api";
import { serverApiFetch } from "@/shared/api/index.server";

// The API is the source of truth: it verifies the token and re-reads the membership, so a
// revoked or changed role shows up here. cache() dedupes calls within one render, so a
// layout and a page can both ask without a second request.
export const getSession = cache(async (): Promise<AuthProfile | null> => {
  try {
    return await serverApiFetch("/auth/me", authProfileSchema);
  } catch (error) {
    // 401 = no session or expired token; anything else (API down, bad response) is a real error
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

// For protected pages: either a session or a redirect to the login page
export async function requireSession(): Promise<AuthProfile> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}
