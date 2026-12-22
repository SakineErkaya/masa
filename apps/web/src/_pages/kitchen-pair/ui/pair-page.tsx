import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDeviceSession, getSession } from "@/entities/session/index.server";
import { safeRedirectPath } from "@/shared/lib";
import { PairForm } from "./pair-form";

export const metadata: Metadata = { title: "Tableti bağla" };

type Props = { searchParams: Promise<{ next?: string | string[] }> };

// On the tablet: the code from the panel turns it into a kitchen screen of its own
export async function PairPage({ searchParams }: Props) {
  const { next: raw } = await searchParams;
  const wanted = safeRedirectPath(Array.isArray(raw) ? raw[0] : raw);
  // Only back into the kitchen: this page has nothing to do with the panel
  const next = wanted.startsWith("/kitchen") ? wanted : "/kitchen";
  // Already paired: nothing to do here
  if (await getDeviceSession()) redirect(next);
  const person = await getSession();

  return (
    <main className="grid min-h-dvh place-items-center bg-kitchen px-6 py-10 text-kitchen-foreground">
      <div className="grid w-full max-w-md gap-8">
        <div className="grid gap-3">
          <h1 className="text-3xl font-extrabold">Tableti mutfağa bağla</h1>
          <p className="text-lg text-kitchen-muted">
            Panelde Tabletler sayfasından &ldquo;Tablet bağla&rdquo;ya bas, çıkan kodu buraya yaz. Tablet bundan sonra kendi
            başına açılır; kimsenin parolası gerekmez.
          </p>
        </div>

        <PairForm next={next} signedIn={person !== null} />

        <p className="text-base text-kitchen-muted">
          {person ? (
            <>
              Bu tablette {person.user.name} olarak giriş yapılmış. Tablet bağlanınca bu oturum kapanır.{" "}
              <Link href={next} className="font-semibold text-kitchen-foreground underline underline-offset-4">
                Hesabınla devam et
              </Link>
            </>
          ) : (
            <>
              Kod yerine{" "}
              <Link
                href={`/login?next=${encodeURIComponent(next)}`}
                className="font-semibold text-kitchen-foreground underline underline-offset-4"
              >
                hesabınla giriş yap
              </Link>
            </>
          )}
        </p>
      </div>
    </main>
  );
}
