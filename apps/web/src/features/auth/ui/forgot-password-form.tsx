"use client";

import { forgotPasswordSchema } from "@repo/shared/auth";
import { Button } from "@repo/ui/components/button";
import { useActionState } from "react";
import { z } from "zod";
import { FormError, FormField } from "@/shared/ui";
import { type AuthFormState, initialAuthFormState, submitAuthForm } from "../model/submit-auth-form";

type State = AuthFormState & { sentTo?: string };
const initialState: State = initialAuthFormState;

// The API answers the same whether or not the account exists, so the page does too
export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(async (_prev: State, formData: FormData): Promise<State> => {
    const result = await submitAuthForm({
      path: "/auth/password/forgot",
      schema: forgotPasswordSchema,
      formData,
      responseSchema: z.undefined(),
    });
    return result ?? { ...initialState, sentTo: String(formData.get("email")).trim() };
  }, initialState);

  if (state.sentTo) {
    return (
      <p role="status" className="text-sm">
        <span className="font-medium">{state.sentTo}</span> adresine bağlı bir hesap varsa parolanı yenilemen için bir
        bağlantı gönderdik. Bağlantı 30 dakika geçerli. Birkaç dakika içinde gelmezse istenmeyen e-postalara da bak.
      </p>
    );
  }

  return (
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
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Gönderiliyor…" : "Bağlantı gönder"}
      </Button>
    </form>
  );
}
