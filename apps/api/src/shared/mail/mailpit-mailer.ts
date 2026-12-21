import type { Mail } from "./mailer";
import { Mailer } from "./mailer";

// Local development: Mailpit (docker compose) keeps every message in its inbox at :8025.
// Its HTTP API, so no SMTP library is needed.
export class MailpitMailer extends Mailer {
  constructor(
    private readonly baseUrl: string,
    private readonly from: string,
  ) {
    super();
  }

  async send(mail: Mail): Promise<void> {
    const res = await fetch(`${this.baseUrl}/api/v1/send`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      // A hung provider must not keep the background send waiting forever
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ From: { Email: this.from }, To: [{ Email: mail.to }], Subject: mail.subject, Text: mail.text, HTML: mail.html }),
    });
    if (!res.ok) throw new Error(`Mailpit answered ${res.status}`);
  }
}
