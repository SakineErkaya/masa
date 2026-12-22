import { Controller, Get } from "@nestjs/common";
import { SALES_VIEWERS } from "@repo/shared/reporting";
import type { AccessTokenPayload } from "../identity/access-token";
import { Roles } from "../identity/auth.decorators";
import { CurrentUser } from "../identity/current-user.decorator";
import { ReportingService } from "./reporting.service";

@Controller("reports")
@Roles(...SALES_VIEWERS)
export class ReportingController {
  constructor(private readonly reporting: ReportingService) {}

  // Everything the dashboard's sales part shows, in one answer
  @Get("sales")
  sales(@CurrentUser() user: AccessTokenPayload) {
    return this.reporting.salesReport(user.restaurantId);
  }
}
