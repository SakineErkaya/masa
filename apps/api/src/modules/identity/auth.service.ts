import { ConflictException, ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import type { AuthProfile, LoginInput, RegisterInput } from "@repo/shared/auth";
import { isUniqueViolation } from "../../shared/prisma/errors";
import { SystemPrismaService } from "../../shared/prisma/system-prisma.service";
import { MembershipsService } from "../tenancy/memberships.service";
import { RestaurantsService } from "../tenancy/restaurants.service";
import type { AccessTokenPayload } from "./access-token";
import { PasswordService } from "./password.service";
import { TokenService } from "./token.service";

type Membership = NonNullable<Awaited<ReturnType<MembershipsService["findForLogin"]>>>;
type User = { id: string; name: string; email: string };

const EMAIL_TAKEN = "Email already registered";
const MAX_REGISTER_ATTEMPTS = 3;

export type Session = {
  accessToken: string;
  refreshToken: string;
  profile: ReturnType<typeof toProfile>;
};

// Typed against the shared contract: if the API shape drifts from what the web reads, this stops compiling
function toProfile(user: User, membership: Membership): AuthProfile {
  return {
    user: { id: user.id, name: user.name, email: user.email },
    restaurant: membership.restaurant,
    role: membership.role,
  };
}

@Injectable()
export class AuthService {
  constructor(
    // Sign-up, login and refresh happen before (or to decide) which restaurant applies
    private readonly prisma: SystemPrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly memberships: MembershipsService,
    private readonly restaurants: RestaurantsService,
  ) {}

  async register(input: RegisterInput): Promise<Session> {
    // Fast path; the unique constraint still guards the race below
    if (await this.emailExists(input.email)) throw new ConflictException(EMAIL_TAKEN);
    // Hash before the transaction: argon2 is slow and must not hold a DB connection
    const passwordHash = await this.passwords.hash(input.password);

    const { user, restaurant } = await this.createAccount(input, passwordHash);
    const membership = await this.memberships.findForLogin(user.id, restaurant.id);
    if (!membership) throw new Error("Membership missing right after registration");
    const refreshToken = await this.tokens.issueRefreshToken(user.id, restaurant.id);
    return this.startSession(user, membership, refreshToken);
  }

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

  // User (identity) + restaurant and OWNER membership (tenancy) commit together or not at all
  private async createAccount(input: RegisterInput, passwordHash: string) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const user = await tx.user.create({ data: { name: input.name, email: input.email, passwordHash } });
          const restaurant = await this.restaurants.createWithOwner(tx, {
            name: input.restaurantName,
            ownerId: user.id,
            forceSuffix: attempt > 1,
          });
          return { user, restaurant };
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // Lost a race: the email was registered meanwhile, or the slug was taken
        if (await this.emailExists(input.email)) throw new ConflictException(EMAIL_TAKEN);
        if (attempt === MAX_REGISTER_ATTEMPTS) throw error;
      }
    }
  }

  private async emailExists(email: string): Promise<boolean> {
    return (await this.prisma.user.count({ where: { email } })) > 0;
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
