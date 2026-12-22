import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { SystemPrismaService } from "../../shared/prisma/system-prisma.service";
import type { ActorTokenPayload, VerifiedActorToken } from "./access-token";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// High-entropy random token: a fast hash is enough and allows lookup by hash
export function sha256(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// One place that defines what a refresh token is: 256 random bits, stored as a hash
function newRefreshToken(userId: string, restaurantId: string, familyId: string) {
  const token = randomBytes(32).toString("base64url");
  const data = {
    userId,
    restaurantId,
    familyId,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  };
  return { token, data };
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    // Refresh tokens are looked up by hash, before the restaurant is known
    private readonly prisma: SystemPrismaService,
  ) {}

  signAccessToken(payload: ActorTokenPayload): Promise<string> {
    return this.jwt.signAsync(payload);
  }

  // Throws on a bad signature, wrong algorithm or expiry, and on any other kind of token signed
  // with the same secret: a valid signature alone doesn't make something a login
  async verifyAccessToken(token: string): Promise<VerifiedActorToken> {
    const payload = await this.jwt.verifyAsync<VerifiedActorToken>(token);
    if (payload.type !== "user" && payload.type !== "device") throw new UnauthorizedException();
    return payload;
  }

  // A new login starts a new family
  async issueRefreshToken(userId: string, restaurantId: string): Promise<string> {
    const { token, data } = newRefreshToken(userId, restaurantId, randomUUID());
    await this.prisma.refreshToken.create({ data });
    return token;
  }

  async rotateRefreshToken(token: string) {
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!stored || stored.expiresAt <= new Date()) throw new UnauthorizedException();

    // A revoked token coming back means it was stolen: kill the whole family
    if (stored.revokedAt) {
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedException();
    }

    const next = newRefreshToken(stored.userId, stored.restaurantId, stored.familyId);
    const rotated = await this.prisma.$transaction(async (tx) => {
      // Atomic claim: of two concurrent requests with the same token, only one wins
      const { count } = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count === 0) return false;
      await tx.refreshToken.create({ data: next.data });
      return true;
    });

    if (!rotated) {
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedException();
    }
    return { refreshToken: next.token, userId: stored.userId, restaurantId: stored.restaurantId };
  }

  // Logout ends the whole session lineage; unknown tokens are ignored
  async revokeByToken(token: string): Promise<void> {
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (stored) await this.revokeFamily(stored.familyId);
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
