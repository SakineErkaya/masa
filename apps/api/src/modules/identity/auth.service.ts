import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { LoginInput } from "@repo/shared/auth";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { MembershipsService } from "../tenancy/memberships.service";
import type { AccessTokenPayload } from "./access-token";
import { PasswordService } from "./password.service";
import { TokenService } from "./token.service";

type Membership = NonNullable<Awaited<ReturnType<MembershipsService["findForLogin"]>>>;
type User = { id: string; name: string; email: string };

export type Session = {
  accessToken: string;
  refreshToken: string;
  profile: ReturnType<typeof toProfile>;
};

function toProfile(user: User, membership: Membership) {
  return {
    user: { id: user.id, name: user.name, email: user.email },
    restaurant: membership.restaurant,
    role: membership.role,
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly memberships: MembershipsService,
  ) {}

  async login({ email, password, restaurantId }: LoginInput): Promise<Session> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Same work and same error whether the email exists or not (no user enumeration)
    const valid = await this.passwords.verify(user?.passwordHash ?? null, password);
    if (!user || !valid) throw new UnauthorizedException("Invalid credentials");

    const membership = await this.memberships.findForLogin(user.id, restaurantId);
    if (!membership) throw new ForbiddenException("No access to this restaurant");

    const refreshToken = await this.tokens.issueRefreshToken(user.id, membership.restaurantId);
    return this.startSession(user, membership, refreshToken);
  }

  async refresh(token: string): Promise<Session> {
    const rotated = await this.tokens.rotateRefreshToken(token);
    // Re-read access on every refresh: removed staff lose access within one access-token TTL
    const user = await this.prisma.user.findUnique({ where: { id: rotated.userId } });
    const membership = await this.memberships.findForLogin(rotated.userId, rotated.restaurantId);
    if (!user || !membership) throw new UnauthorizedException();
    return this.startSession(user, membership, rotated.refreshToken);
  }

  logout(refreshToken: string): Promise<void> {
    return this.tokens.revokeByToken(refreshToken);
  }

  async me({ sub, restaurantId }: AccessTokenPayload) {
    const user = await this.prisma.user.findUnique({ where: { id: sub } });
    const membership = await this.memberships.findForLogin(sub, restaurantId);
    if (!user || !membership) throw new UnauthorizedException();
    return toProfile(user, membership);
  }

  private async startSession(user: User, membership: Membership, refreshToken: string): Promise<Session> {
    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      type: "user",
      restaurantId: membership.restaurantId,
      role: membership.role,
    });
    return { accessToken, refreshToken, profile: toProfile(user, membership) };
  }
}
