import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicMenu } from "../api/get-public-menu";
import { getPublicTable } from "../api/get-public-table";
import { EmptyMenu } from "./guest-message";
import { GuestMenu } from "./guest-menu";

// code: only when the guest came from a table's QR
type GuestMenuPageProps = { params: Promise<{ slug: string; code?: string }> };

export async function generateMetadata({ params }: GuestMenuPageProps): Promise<Metadata> {
  const menu = await getPublicMenu((await params).slug);
  // absolute: guests see the restaurant's name, not "· Masa"
  return { title: { absolute: menu ? `${menu.restaurant.name} menüsü` : "Menü bulunamadı" } };
}

export async function GuestMenuPage({ params }: GuestMenuPageProps) {
  const { slug, code } = await params;
  const [menu, table] = await Promise.all([getPublicMenu(slug), code ? getPublicTable(slug, code) : null]);
  if (!menu) notFound();
  if (menu.categories.length === 0) return <EmptyMenu restaurantName={menu.restaurant.name} />;
  return (
    <GuestMenu
      slug={slug}
      restaurantName={menu.restaurant.name}
      // An old QR still opens the menu; it only can't say which table this is
      tableName={code ? (table?.name ?? "Masa tanınmadı") : null}
      tableCode={code && table ? code : null}
      categories={menu.categories}
    />
  );
}
