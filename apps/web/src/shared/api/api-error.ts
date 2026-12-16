import { z } from "zod";

// Shape of the API's error bodies: Nest's HttpException ({ message }) and our
// ZodValidationPipe ({ message, errors: { field: [...] } })
const errorBodySchema = z.object({
  message: z.union([z.string(), z.array(z.string())]).optional(),
  errors: z.record(z.string(), z.array(z.string())).optional(),
});

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    // Per-field validation messages, e.g. { email: ["Invalid email address"] }
    readonly fieldErrors: Record<string, string[]> = {},
    // The whole answer, for endpoints that say more (e.g. why an order was refused)
    readonly body: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function toApiError(res: Response): Promise<ApiError> {
  // The body may be empty or not JSON (e.g. a proxy error page): fall back to the status text
  const body: unknown = await res.json().catch(() => null);
  const parsed = errorBodySchema.safeParse(body);
  const message = parsed.success ? parsed.data.message : undefined;
  return new ApiError(
    res.status,
    (Array.isArray(message) ? message.join(", ") : message) ?? res.statusText,
    parsed.success ? (parsed.data.errors ?? {}) : {},
    body,
  );
}
