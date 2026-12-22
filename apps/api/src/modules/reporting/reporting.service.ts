import { Injectable } from "@nestjs/common";
import { SALES_DAYS, SALES_LIST_DAYS, type SalesReport } from "@repo/shared/reporting";
import { PaymentsQuery } from "../billing/application/payments-query";
import { SalesQuery } from "../ordering/application/sales-query";
import { RestaurantsService } from "../tenancy/restaurants.service";

const TOP_ITEMS = 5;

// The dashboard's numbers, put together from the modules that own them. Holds no data itself:
// always as current as the orders and payments.
@Injectable()
export class ReportingService {
  constructor(
    private readonly sales: SalesQuery,
    private readonly payments: PaymentsQuery,
    private readonly restaurants: RestaurantsService,
  ) {}

  async salesReport(restaurantId: string): Promise<SalesReport> {
    // Days are the restaurant's days, wherever the server runs
    const { timezone } = await this.restaurants.findCurrent(restaurantId);
    const [today, days, topItems, paymentMethods, prepTime] = await Promise.all([
      this.sales.today(restaurantId, timezone),
      this.sales.dailySales(restaurantId, timezone, SALES_DAYS),
      this.sales.topItems(restaurantId, timezone, SALES_LIST_DAYS, TOP_ITEMS),
      this.payments.byMethod(restaurantId, timezone, SALES_LIST_DAYS),
      this.sales.prepTime(restaurantId, timezone, SALES_LIST_DAYS),
    ]);
    return { today, days, topItems, paymentMethods, prepTime };
  }
}
