"use client";

import { loginSchema } from "@repo/shared/auth";
import { Button } from "@repo/ui/components/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { FormError, FormField } from "@/shared/ui";
import { type AuthFormState, initialAuthFormState, submitAuthForm } from "../model/submit-auth-form";

// `next` is already sanitized by the page (safeRedirectPath)
export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(async (_prev: AuthFormState, formData: FormData) => {
    const result = await submitAuthForm({
      path: "/auth/login",
      schema: loginSchema,
      formData,
      statusMessages: {
        401: "E-posta veya parola hatalı.",
        403: "Bu hesap henüz bir restorana bağlı değil.",
      },
    });
    if (result) return result;
    router.replace(next);
    return initialAuthFormState;
  }, initialAuthFormState);

  return (
    // noValidate: show our (Turkish, consistent) messages instead of the browser's bubbles
    <form action={formAction} noValidate className="grid gap-4">
      <FormError message={state.formError} />
      <FormField
        label="E-posta"
        name="email"
        type="email"
        autoComplete="email"
        defaultValue={state.values.email}
        errors={state.fieldErrors.email}
        required
      />
      <FormField
        label="Parola"
        name="password"
        type="password"
        autoComplete="current-password"
        errors={state.fieldErrors.password}
        required
      />
      <Link href="/forgot-password" className="-mt-2 justify-self-end text-sm text-muted-foreground underline-offset-4 hover:underline">
        Parolamı unuttum
      </Link>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Giriş yapılıyor…" : "Giriş yap"}
      </Button>
    </form>
  );
}
