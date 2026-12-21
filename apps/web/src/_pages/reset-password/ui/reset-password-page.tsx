import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@repo/ui/components/card";
import type { Metadata } from "next";
import { ResetPasswordForm } from "@/features/auth";

export const metadata: Metadata = { title: "Yeni parola" };

export function ResetPasswordPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Yeni parola</CardTitle>
        <CardDescription>Kaydettiğinde bütün cihazlardaki oturumların kapanır; yeni parolanla giriş yaparsın.</CardDescription>
      </CardHeader>
      <CardContent>
        <ResetPasswordForm />
      </CardContent>
    </Card>
  );
}
