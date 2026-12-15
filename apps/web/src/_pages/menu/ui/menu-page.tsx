import { menuSchema } from "@repo/shared/menu";
import type { Metadata } from "next";
import { parseMenuLink } from "@/entities/menu";
import { canEditMenu } from "@/entities/session";
import { requireSession } from "@/entities/session/index.server";
import { serverApiFetch } from "@/shared/api/index.server";
import { MenuWorkspace } from "./menu-workspace";

export const metadata: Metadata = { title: "Menü" };

type MenuPageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function MenuPage({ searchParams }: MenuPageProps) {
  const [session, menu, params] = await Promise.all([
    requireSession(),
    serverApiFetch("/menu", menuSchema),
    searchParams,
  ]);
  const link = parseMenuLink(params);
  return (
    <MenuWorkspace
      // A different link is a different starting point: drop the old filters and start from it
      key={JSON.stringify(link)}
      categories={menu.categories}
      // Hiding controls is only for a clean UI: the API rejects writes from other roles anyway
      editable={canEditMenu(session.role)}
      link={link}
    />
  );
}
