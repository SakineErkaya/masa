import "server-only";
import { authProfileSchema, type AuthProfile } from "@repo/shared/auth";
import { deviceProfileSchema, type DeviceProfile } from "@repo/shared/device";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ApiError } from "@/shared/api";
import { serverApiFetch } from "@/shared/api/index.server";

// Asks the API for one kind of session; null when this browser doesn't hold that kind.
// 401 = no session or expired token; 403 = a valid token of the other kind (a kitchen tablet's
// token on a person's route, or the other way round). Anything else is a real error.
async function ask<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return null;
    throw error;
  }
}

// The API is the source of truth: it verifies the token and re-reads the membership, so a
// revoked or changed role shows up here. cache() dedupes calls within one render, so a
// layout and a page can both ask without a second request.
export const getSession = cache((): Promise<AuthProfile | null> => ask(() => serverApiFetch("/auth/me", authProfileSchema)));

// A paired kitchen tablet. Re-read on every page load, so an unpaired tablet stops at once.
export const getDeviceSession = cache(
  (): Promise<DeviceProfile | null> => ask(() => serverApiFetch("/auth/device", deviceProfileSchema)),
);

// For protected pages: either a session or a redirect to the login page
export async function requireSession(): Promise<AuthProfile> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

// The kitchen screen opens for a signed-in person or a paired tablet; a person comes first, as in
// the silent renew. Neither: the tablet is sent to pair itself (with a way to sign in instead).
export async function requireKitchenSession(): Promise<
  { kind: "user"; session: AuthProfile } | { kind: "device"; session: DeviceProfile }
> {
  const user = await getSession();
  if (user) return { kind: "user", session: user };
  const device = await getDeviceSession();
  if (device) return { kind: "device", session: device };
  redirect("/kitchen/bagla");
}
