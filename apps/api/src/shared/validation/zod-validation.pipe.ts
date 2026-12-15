import type { PipeTransform } from "@nestjs/common";
import { z, type ZodType } from "zod";
import { validationError } from "./validation-error";

// Usage: @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput
export class ZodValidationPipe<T extends ZodType>
  implements PipeTransform<unknown, z.output<T>>
{
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw validationError(z.flattenError(result.error).fieldErrors);
    }
    // Parsed data: normalized values, unknown keys stripped (blocks mass assignment)
    return result.data;
  }
}
