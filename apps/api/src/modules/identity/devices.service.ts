import { randomBytes, randomInt } from "node:crypto";
import { ConflictException, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import {
  DEVICE_ROLE,
  PAIRING_CODE_LENGTH,
  PAIRING_TTL_MINUTES,
  type Device,
  type DeviceProfile,
  type Pairing,
} from "@repo/shared/device";
import { isUniqueViolation } from "../../shared/prisma/errors";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { SystemPrismaService } from "../../shared/prisma/system-prisma.service";
import { RestaurantsService } from "../tenancy/restaurants.service";
import { sha256, TokenService } from "./token.service";

// A tablet in daily use never has to be paired again: every refresh moves this forward
export const DEVICE_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;
// More open codes than this at once is not a kitchen being set up: it only widens what a guesser can hit
const MAX_OPEN_PAIRINGS = 5;
const CODE_ATTEMPTS = 3;

export type DeviceSession = { accessToken: string; deviceToken: string; profile: DeviceProfile };

const newDeviceToken = () => {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: sha256(token), expiresAt: new Date(Date.now() + DEVICE_TOKEN_TTL_MS) };
};

const INVALID_CODE = "Kod geçersiz ya da süresi dolmuş; panelden yeni kod al.";

@Injectable()
export class DevicesService {
  constructor(
    private readonly prisma: PrismaService,
    // Using a code and refreshing a tablet happen before the restaurant is known: the code or the
    // token says which one. Everything else is scoped with forTenant().
    private readonly systemPrisma: SystemPrismaService,
    private readonly tokens: TokenService,
    private readonly restaurants: RestaurantsService,
  ) {}

  // The manager's side: a short code to type on the tablet. Shown once; only its hash is kept.
  async createPairing(restaurantId: string, userId: string, name: string): Promise<Pairing> {
    const db = this.prisma.forTenant(restaurantId);
    const now = new Date();
    // Used and expired codes are of no use to anyone; they would only collide with new ones
    await db.devicePairing.deleteMany({ where: { restaurantId, OR: [{ usedAt: { not: null } }, { expiresAt: { lte: now } }] } });
    if ((await db.devicePairing.count({ where: { restaurantId } })) >= MAX_OPEN_PAIRINGS) {
      throw new ConflictException("Çok fazla açık kod var; birkaç dakika sonra yeniden dene.");
    }

    const expiresAt = new Date(now.getTime() + PAIRING_TTL_MINUTES * 60 * 1000);
    for (let attempt = 1; ; attempt++) {
      const code = randomInt(0, 10 ** PAIRING_CODE_LENGTH).toString().padStart(PAIRING_CODE_LENGTH, "0");
      try {
        await db.devicePairing.create({ data: { restaurantId, name, codeHash: sha256(code), expiresAt, createdById: userId } });
        return { code, expiresAt: expiresAt.toISOString() };
      } catch (error) {
        // Another restaurant holds the same code right now: draw again
        if (!isUniqueViolation(error) || attempt === CODE_ATTEMPTS) throw error;
      }
    }
  }

  // The tablet's side: the code becomes a device with its own long-lived token
  async pair(code: string): Promise<DeviceSession> {
    const { token, tokenHash, expiresAt } = newDeviceToken();
    const device = await this.systemPrisma.$transaction(async (tx) => {
      const pairing = await tx.devicePairing.findUnique({ where: { codeHash: sha256(code) } });
      if (!pairing) return null;
      // Atomic claim: of two tablets typing the same code at once, only one wins
      const { count } = await tx.devicePairing.updateMany({
        where: { id: pairing.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (count === 0) return null;
      return tx.device.create({
        data: { restaurantId: pairing.restaurantId, name: pairing.name, tokenHash, expiresAt, pairedById: pairing.createdById },
      });
    });
    if (!device) throw new UnauthorizedException(INVALID_CODE);
    return this.startSession(device, token);
  }

  // A new token on every refresh; the old one stops working at once
  async refresh(token: string): Promise<DeviceSession> {
    const device = await this.systemPrisma.device.findUnique({ where: { tokenHash: sha256(token) } });
    if (!device || device.revokedAt || device.expiresAt <= new Date()) throw new UnauthorizedException();
    const next = newDeviceToken();
    // Conditional on the old hash: two refreshes racing with one token can't both succeed
    const { count } = await this.systemPrisma.device.updateMany({
      where: { id: device.id, tokenHash: device.tokenHash, revokedAt: null },
      data: { tokenHash: next.tokenHash, expiresAt: next.expiresAt, lastSeenAt: new Date() },
    });
    if (count === 0) throw new UnauthorizedException();
    return this.startSession(device, next.token);
  }

  // "Bu tableti çıkar" on the tablet itself; an unknown token is ignored
  async signOut(token: string): Promise<void> {
    await this.systemPrisma.device.updateMany({
      where: { tokenHash: sha256(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // Re-read on every page load: an unpaired tablet stops here, not only at its next refresh
  async profile(restaurantId: string, deviceId: string): Promise<DeviceProfile> {
    const device = await this.prisma.forTenant(restaurantId).device.findFirst({ where: { id: deviceId, revokedAt: null } });
    if (!device) throw new UnauthorizedException();
    return this.toProfile(device);
  }

  async list(restaurantId: string): Promise<{ devices: Device[] }> {
    const devices = await this.prisma.forTenant(restaurantId).device.findMany({
      where: { restaurantId, revokedAt: null },
      orderBy: { createdAt: "asc" },
      include: { pairedBy: { select: { name: true } } },
    });
    return {
      devices: devices.map((device) => ({
        id: device.id,
        name: device.name,
        lastSeenAt: device.lastSeenAt.toISOString(),
        createdAt: device.createdAt.toISOString(),
        pairedBy: device.pairedBy?.name ?? null,
      })),
    };
  }

  // Its refresh stops now; an access token already out lives until it expires (at most 15 minutes)
  async revoke(restaurantId: string, deviceId: string): Promise<void> {
    const { count } = await this.prisma.forTenant(restaurantId).device.updateMany({
      where: { id: deviceId, restaurantId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count === 0) throw new NotFoundException();
  }

  private async startSession(device: { id: string; restaurantId: string; name: string }, deviceToken: string) {
    const accessToken = await this.tokens.signAccessToken({
      sub: device.id,
      type: "device",
      restaurantId: device.restaurantId,
      role: DEVICE_ROLE,
    });
    return { accessToken, deviceToken, profile: await this.toProfile(device) };
  }

  private async toProfile(device: { id: string; restaurantId: string; name: string }): Promise<DeviceProfile> {
    const restaurant = await this.restaurants.findCurrent(device.restaurantId);
    return { device: { id: device.id, name: device.name }, restaurant: { id: restaurant.id, name: restaurant.name }, role: DEVICE_ROLE };
  }
}
