"use client";

import { resetPasswordSchema } from "@repo/shared/auth";
import { Button } from "@repo/ui/components/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { z } from "zod";
import { FormError, FormField } from "@/shared/ui";
import { type AuthFormState, initialAuthFormState, submitAuthForm } from "../model/submit-auth-form";

const DEAD_LINK = "Bu bağlantının süresi dolmuş ya da daha önce kullanılmış.";

const askAgain = (
  <Link href="/forgot-password" className="font-medium text-foreground underline underline-offset-4">
    Yeni bağlantı iste
  </Link>
);

// The token comes after "#" in the mailed link: browsers never send that part to a server
export function ResetPasswordForm() {
  const router = useRouter();
  // undefined until the browser has read the address (the server can't see the fragment)
  const [token, setToken] = useState<string>();

  useEffect(() => {
    // Read the token, then drop it from the address bar so it stays out of the history. One already read is
    // kept: effects may run twice (React Strict Mode) and the second run sees no fragment.
    const readLink = () => {
      const fromLink = window.location.hash.slice(1);
      if (fromLink) window.history.replaceState(null, "", window.location.pathname);
      setToken((current) => fromLink || (current ?? ""));
    };
    readLink();
    // A link pasted into this already open page changes only the fragment: no reload
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, []);

  const [state, formAction, pending] = useActionState(async (_prev: AuthFormState, formData: FormData) => {
    const result = await submitAuthForm({
      path: "/auth/password/reset",
      schema: resetPasswordSchema,
      formData,
      responseSchema: z.undefined(),
      statusMessages: { 400: DEAD_LINK },
    });
    if (result) return result;
    router.replace("/login?reset=done");
    return initialAuthFormState;
  }, initialAuthFormState);

  if (token === undefined) return null;
  if (!token) {
    return (
      <p className="text-sm text-muted-foreground">
        Bu bağlantı eksik görünüyor. E-postadaki bağlantıyı tam olarak aç ya da {askAgain}.
      </p>
    );
  }

  // A cut-off link fails the token check in the browser; the API says 400 for a used or old one
  const formError = state.fieldErrors.token ? DEAD_LINK : state.formError;
  return (
    <form action={formAction} noValidate className="grid gap-4">
      <FormError message={formError} />
      {formError === DEAD_LINK && <p className="text-sm">{askAgain}</p>}
      <input type="hidden" name="token" value={token} />
      <FormField
        label="Yeni parola"
        name="password"
        type="password"
        autoComplete="new-password"
        errors={state.fieldErrors.password}
        required
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Kaydediliyor…" : "Parolayı kaydet"}
      </Button>
    </form>
  );
}
