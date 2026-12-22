import { Module } from "@nestjs/common";
import { OrderingModule } from "../ordering/ordering.module";
import { BillingService } from "./application/billing.service";
import { PaymentsQuery } from "./application/payments-query";
import { PaymentRepository } from "./infrastructure/payment-repository";
import { BillingController } from "./presentation/billing.controller";

// Rich module: domain (pure bill rules) <- application <- infrastructure / presentation.
// Owns the payment tables; checks and their lines come from ordering's CheckLedger. The arrow
// points one way only: ordering knows nothing about payments.
@Module({
  imports: [OrderingModule],
  controllers: [BillingController],
  providers: [BillingService, PaymentRepository, PaymentsQuery],
  // For reporting: read-only figures, never the tables
  exports: [PaymentsQuery],
})
export class BillingModule {}
