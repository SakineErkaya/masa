import "@/shared/lib/zod-locale";
import { authProfileSchema } from "@repo/shared/auth";
import { z } from "zod";
import { ApiError, apiFetch, jsonBody } from "@/shared/api";

export type AuthFormState = {
  // Typed values come back so the inputs can be refilled: React resets a form after its action runs
  values: Record<string, string>;
  fieldErrors: Partial<Record<string, string[]>>;
  formError?: string;
};

export const initialAuthFormState: AuthFormState = { values: {}, fieldErrors: {} };

type SubmitOptions = {
  path: string;
  schema: z.ZodType;
  formData: FormData;
  // Friendly messages for expected API statuses, e.g. { 401: "E-posta veya parola hatalı" }
  statusMessages?: Partial<Record<number, string>>;
  // What a success returns: the signed-in profile by default, nothing (204) for the password pages
  responseSchema?: z.ZodType;
};

// Validate in the browser with the same schema the API uses, then call the API.
// Returns null on success, otherwise the state to render.
export async function submitAuthForm({
  path,
  schema,
  formData,
  statusMessages = {},
  responseSchema = authProfileSchema,
}: SubmitOptions): Promise<AuthFormState | null> {
  const input = Object.fromEntries([...formData].filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  // Never echo the password back into the page
  const { password: _password, ...values } = input;

  const parsed = schema.safeParse(input);
  if (!parsed.success) return { values, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  try {
    await apiFetch(path, responseSchema, jsonBody(parsed.data));
    return null;
  } catch (error) {
    if (error instanceof ApiError) {
      // 429: the API already says, in Turkish, how long to wait
      const known = statusMessages[error.status] ?? (error.status === 429 ? error.message : undefined);
      const hasFieldErrors = Object.keys(error.fieldErrors).length > 0;
      return {
        values,
        fieldErrors: error.fieldErrors,
        formError: known ?? (hasFieldErrors ? undefined : "Bir şeyler ters gitti. Lütfen tekrar deneyin."),
      };
    }
    // fetch throws TypeError when the network or the API is down
    return { values, fieldErrors: {}, formError: "Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin." };
  }
}
