import { menuSchema } from "@repo/shared/menu";
import { Button } from "@repo/ui/components/button";
import type { Metadata } from "next";
import { MenuItemLine } from "./menu-item-line";
import { canEditMenu } from "@/entities/session";
import { requireSession } from "@/entities/session/index.server";
import { AddCategoryForm } from "./add-category-form";
import { AvailabilitySwitch } from "./availability-switch";
import { CategoryHeading } from "./category-heading";
import { ItemDialog } from "./item-dialog";
import { serverApiFetch } from "@/shared/api/index.server";

export const metadata: Metadata = { title: "Menü" };

export async function MenuPage() {
  const [session, menu] = await Promise.all([requireSession(), serverApiFetch("/menu", menuSchema)]);
  // Hiding controls is only for a clean UI: the API rejects writes from other roles anyway
  const editable = canEditMenu(session.role);
  const { categories } = menu;
  const itemCount = categories.reduce((sum, c) => sum + c.items.length, 0);

  return (
    <main className="grid max-w-3xl gap-10">
      <header className="grid gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Menü</h1>
          <p className="text-sm text-muted-foreground">{categories.length} kategori, {itemCount} ürün. Fiyatlar KDV dahil.</p>
        </div>
        {editable && <AddCategoryForm />}
      </header>

      {categories.length === 0 && (
        <p className="text-muted-foreground">
          {editable ? "Menü boş. İlk kategoriyi ekleyerek başlayın." : "Menüde henüz ürün yok."}
        </p>
      )}

      {categories.map((category) => (
        <section key={category.id} className="grid gap-1">
          {editable ? (
            <CategoryHeading category={category}>
              <ItemDialog
                mode="create"
                categoryId={category.id}
                categories={categories}
                trigger={<Button size="sm" variant="outline">Ürün ekle</Button>}
              />
            </CategoryHeading>
          ) : (
            <h2 className="border-b pb-2 text-lg font-semibold tracking-tight">{category.name}</h2>
          )}

          {category.items.length === 0 ? (
            <p className="py-3 text-sm text-muted-foreground">Bu kategoride ürün yok.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {category.items.map((item) => (
                <MenuItemLine
                  key={item.id}
                  item={item}
                  actions={
                    editable && (
                      <>
                        <AvailabilitySwitch item={item} />
                        <ItemDialog
                          mode="edit"
                          item={item}
                          categories={categories}
                          trigger={<Button size="sm" variant="ghost">Düzenle</Button>}
                        />
                      </>
                    )
                  }
                />
              ))}
            </ul>
          )}
        </section>
      ))}
    </main>
  );
}
