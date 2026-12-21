import { type Mail, Mailer } from "../src/shared/mail/mailer";

// Keeps sent mail in memory so e2e tests can read the link a user would get
export class MemoryMailer extends Mailer {
  readonly sent: Mail[] = [];

  async send(mail: Mail): Promise<void> {
    this.sent.push(mail);
  }

  // Reset mail goes out in the background after the response, so tests wait for it
  async waitFor(to: string, timeoutMs = 2000): Promise<Mail> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const mail = this.sent.filter((m) => m.to === to).at(-1);
      if (mail) return mail;
      if (Date.now() > deadline) throw new Error(`No mail to ${to}`);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
}
