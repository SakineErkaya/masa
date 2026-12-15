import { z } from "zod";

// What the address of the menu page can say: /dashboard/menu?durum=tukendi&urun=...
// The panel writes these links and the menu page reads them, so both sides live here.
// .catch(): an old or hand-edited link opens the plain menu instead of an error page.
const menuLinkSchema = z.object({
  kategori: z.uuid().optional().catch(undefined),
  urun: z.uuid().optional().catch(undefined),
  durum: z.enum(["tukendi", "satista"]).optional().catch(undefined),
  kontrol: z.enum(["eksik"]).optional().catch(undefined),
});

export type MenuLink = z.infer<typeof menuLinkSchema>;

export function menuHref(link: MenuLink = {}): string {
  const query = new URLSearchParams(Object.entries(link).filter(([, value]) => value)).toString();
  return query ? `/dashboard/menu?${query}` : "/dashboard/menu";
}

export const parseMenuLink = (params: Record<string, string | string[] | undefined>): MenuLink =>
  menuLinkSchema.parse(params);
