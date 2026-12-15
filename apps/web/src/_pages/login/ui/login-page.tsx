import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@repo/ui/components/card";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/entities/session/index.server";
import { LoginForm } from "@/features/auth";
import { safeRedirectPath } from "@/shared/lib";

export const metadata: Metadata = { title: "Giriş yap" };

type LoginPageProps = { searchParams: Promise<{ next?: string | string[] }> };

export async function LoginPage({ searchParams }: LoginPageProps) {
  const { next: rawNext } = await searchParams;
  const next = safeRedirectPath(Array.isArray(rawNext) ? rawNext[0] : rawNext);
  // Checked here, not in the proxy: the API validates the token, so a stale cookie can't cause a redirect loop
  if (await getSession()) redirect(next);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Giriş yap</CardTitle>
        <CardDescription>Restoran paneline erişmek için hesabınla giriş yap.</CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm next={next} />
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        Hesabın yok mu?&nbsp;
        <Link href="/register" className="font-medium text-foreground underline-offset-4 hover:underline">
          Restoranını kaydet
        </Link>
      </CardFooter>
    </Card>
  );
}
