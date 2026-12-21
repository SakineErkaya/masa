import { randomBytes } from "node:crypto";
import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Env } from "../../shared/config/env";
import { Mailer } from "../../shared/mail/mailer";
import { SystemPrismaService } from "../../shared/prisma/system-prisma.service";
import { resetMail } from "./password-reset.mail";
import { PasswordService } from "./password.service";
import { sha256 } from "./token.service";

export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

const linkIsDead = () =>
  new BadRequestException("Bu bağlantının süresi dolmuş ya da daha önce kullanılmış. Yeni bir bağlantı isteyin.");

// "Şifremi unuttum". Nobody is signed in yet, so the system connection (no RLS) is used, as for
// login. Tokens are stored as hashes: a database leak gives no working link.
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);
  private readonly webUrl: string;

  constructor(
    private readonly prisma: SystemPrismaService,
    private readonly passwords: PasswordService,
    private readonly mailer: Mailer,
    config: ConfigService<Env, true>,
  ) {
    this.webUrl = config.get("WEB_URL", { infer: true });
  }

  // Returns at once and the same way whether or not the account exists: neither the answer nor
  // its timing tells a stranger which e-mails have accounts. The mail goes out in the background.
  request(email: string): void {
    this.sendLink(email).catch((error: unknown) => {
      this.logger.error(`Password reset mail failed: ${(error as Error).message}`);
    });
  }

  private async sendLink(email: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email }, select: { id: true, name: true, email: true } });
    if (!user) return;
    const token = randomBytes(32).toString("base64url");
    const now = new Date();
    const [, created] = await this.prisma.$transaction([
      // Only the newest link works
      this.prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MS) },
        select: { id: true },
      }),
    ]);
    // After "#": browsers never send that part to a server, so the token stays out of logs
    const link = `${this.webUrl}/reset-password#${token}`;
    await this.mailer.send({ to: user.email, ...resetMail(user.name, link, RESET_TOKEN_TTL_MS / 60_000) }, created.id);
  }

  // New password, every device signed out. The token is claimed by the same UPDATE that checks it,
  // so two tabs sending one link at once can't both use it.
  async reset(token: string, password: string): Promise<void> {
    const stored = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(token) },
      select: { id: true, userId: true, usedAt: true, expiresAt: true },
    });
    if (!stored || stored.usedAt || stored.expiresAt <= new Date()) throw linkIsDead();
    // Slow on purpose (argon2), so done before the transaction opens
    const passwordHash = await this.passwords.hash(password);

    await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const { count } = await tx.passwordResetToken.updateMany({
        where: { id: stored.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      });
      if (count === 0) throw linkIsDead();
      await tx.user.update({ where: { id: stored.userId }, data: { passwordHash } });
      // Whoever knew the old password is signed out everywhere (access tokens end within 15 minutes)
      await tx.refreshToken.updateMany({ where: { userId: stored.userId, revokedAt: null }, data: { revokedAt: now } });
    });
  }
}
