import { Injectable, type OnModuleInit } from "@nestjs/common";
import { TableUsage } from "../../floor/table-usage";
import { CheckRepository } from "../infrastructure/check-repository";

// Tells floor that a table with an open check can't be archived: its guests would lose their
// QR and the cash desk its table. Registered at start-up, so floor never imports ordering.
@Injectable()
export class TableInUseRegistration implements OnModuleInit {
  constructor(
    private readonly usage: TableUsage,
    private readonly checks: CheckRepository,
  ) {}

  onModuleInit() {
    this.usage.register(async (tx, restaurantId, tableId) =>
      (await this.checks.lockOpen(tx, restaurantId, tableId)) ? "Masada açık adisyon var; önce kasada kapatın." : null,
    );
  }
}
