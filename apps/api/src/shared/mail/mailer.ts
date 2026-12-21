export type Mail = { to: string; subject: string; text: string; html: string };

/**
 * Port for sending e-mail. Modules depend on this class, never on a provider; MailModule picks the
 * adapter (Mailpit locally, Resend in production, memory in tests). An abstract class because
 * Nest needs a runtime value as the injection token.
 */
export abstract class Mailer {
  // `key` makes a retried send arrive once (providers that support it)
  abstract send(mail: Mail, key: string): Promise<void>;
}
