import { ConflictException } from "@nestjs/common";
import type { OrderRefusal } from "@repo/shared/ordering";

// 409 with a reason the phone can act on and a message it can show as it is
export const refuse = (refusal: OrderRefusal) => new ConflictException(refusal);
