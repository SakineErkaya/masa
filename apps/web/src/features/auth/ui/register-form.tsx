"use client";

import { registerSchema } from "@repo/shared/auth";
import { Button } from "@repo/ui/components/button";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { FormField } from "@/shared/ui";
import { type AuthFormState, initialAuthFormState, submitAuthForm } from "../model/submit-auth-form";
import { FormError } from "./form-error";

// Creates the user, their restaurant and the OWNER membership in one step
export function RegisterForm() {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(async (_prev: AuthFormState, formData: FormData) => {
    const result = await submitAuthForm({
      path: "/auth/register",
      schema: registerSchema,
      formData,
      statusMessages: { 409: "Bu e-posta adresiyle kayıtlı bir hesap var. Giriş yapmayı deneyin." },
    });
    if (result) return result;
    router.replace("/dashboard");
    return initialAuthFormState;
  }, initialAuthFormState);

  return (
    <form action={formAction} noValidate className="grid gap-4">
      <FormError message={state.formError} />
      <FormField
        label="Adınız"
        name="name"
        autoComplete="name"
        defaultValue={state.values.name}
        errors={state.fieldErrors.name}
        required
      />
      <FormField
        label="Restoranınızın adı"
        name="restaurantName"
        autoComplete="organization"
        defaultValue={state.values.restaurantName}
        errors={state.fieldErrors.restaurantName}
        required
      />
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
        autoComplete="new-password"
        minLength={8}
        errors={state.fieldErrors.password}
        required
      />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Hesap oluşturuluyor…" : "Hesap oluştur"}
      </Button>
    </form>
  );
}
