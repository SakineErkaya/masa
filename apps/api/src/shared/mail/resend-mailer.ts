import type { Mail } from "./mailer";
import { Mailer } from "./mailer";

// Production: Resend's e-mail API. Idempotency-Key: a send that is retried arrives once.
export class ResendMailer extends Mailer {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
  ) {
    super();
  }

  async send(mail: Mail, key: string): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      // A hung provider must not keep the background send waiting forever
      signal: AbortSignal.timeout(10_000),
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "content-type": "application/json",
        "idempotency-key": key,
      },
      body: JSON.stringify({ from: this.from, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    });
    // The body may name the problem; the key never appears in it
    if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
}
