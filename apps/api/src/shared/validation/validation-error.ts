import { BadRequestException } from "@nestjs/common";

// The same 400 body ZodValidationPipe sends, for rules only the service can check
// (e.g. "this category exists"), so clients show it under the right field.
export function validationError(errors: Partial<Record<string, string[]>>): BadRequestException {
  return new BadRequestException({ message: "Validation failed", errors });
}
