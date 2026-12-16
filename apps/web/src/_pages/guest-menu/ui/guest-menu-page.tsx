import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicMenu } from "../api/get-public-menu";
import { EmptyMenu } from "./guest-message";
import { GuestMenu } from "./guest-menu";

type GuestMenuPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: GuestMenuPageProps): Promise<Metadata> {
  const menu = await getPublicMenu((await params).slug);
  // absolute: guests see the restaurant's name, not "· Masa"
  return { title: { absolute: menu ? `${menu.restaurant.name} menüsü` : "Menü bulunamadı" } };
}

export async function GuestMenuPage({ params }: GuestMenuPageProps) {
  const { slug } = await params;
  const menu = await getPublicMenu(slug);
  if (!menu) notFound();
  if (menu.categories.length === 0) return <EmptyMenu restaurantName={menu.restaurant.name} />;
  return (
    <GuestMenu
      slug={slug}
      restaurantName={menu.restaurant.name}
      categories={menu.categories}
    />
  );
}
