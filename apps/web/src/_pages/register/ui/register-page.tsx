import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@repo/ui/components/card";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/entities/session/index.server";
import { RegisterForm } from "@/features/auth";

export const metadata: Metadata = { title: "Kayıt ol" };

export async function RegisterPage() {
  if (await getSession()) redirect("/dashboard");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Restoranını kaydet</CardTitle>
        <CardDescription>Hesabını ve restoranını birkaç saniyede oluştur.</CardDescription>
      </CardHeader>
      <CardContent>
        <RegisterForm />
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        Zaten hesabın var mı?&nbsp;
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Giriş yap
        </Link>
      </CardFooter>
    </Card>
  );
}
