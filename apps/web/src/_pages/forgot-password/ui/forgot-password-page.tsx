import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@repo/ui/components/card";
import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/features/auth";

export const metadata: Metadata = { title: "Parolamı unuttum" };

export function ForgotPasswordPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Parolamı unuttum</CardTitle>
        <CardDescription>Hesabının e-postasını yaz, yeni parola belirlemen için bir bağlantı gönderelim.</CardDescription>
      </CardHeader>
      <CardContent>
        <ForgotPasswordForm />
      </CardContent>
      <CardFooter className="text-sm text-muted-foreground">
        Hatırladın mı?&nbsp;
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Giriş yap
        </Link>
      </CardFooter>
    </Card>
  );
}
