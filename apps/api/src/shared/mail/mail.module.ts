import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../config/env";
import { Mailer } from "./mailer";
import { MailpitMailer } from "./mailpit-mailer";
import { ResendMailer } from "./resend-mailer";

function createMailer(config: ConfigService<Env, true>): Mailer {
  const from = config.get("MAIL_FROM", { infer: true });
  if (config.get("MAIL_DRIVER", { infer: true }) === "mailpit") {
    return new MailpitMailer(config.get("MAILPIT_URL", { infer: true }), from);
  }
  // validateEnv has already checked RESEND_API_KEY when the driver is resend
  return new ResendMailer(config.getOrThrow("RESEND_API_KEY", { infer: true }), from);
}

// Not global: only modules that send mail import it
@Module({
  providers: [{ provide: Mailer, inject: [ConfigService], useFactory: createMailer }],
  exports: [Mailer],
})
export class MailModule {}
