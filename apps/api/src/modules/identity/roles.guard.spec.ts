import { ForbiddenException, type ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { describe, expect, it } from "vitest";
import type { Role } from "../../generated/prisma/enums";
import type { AccessTokenPayload } from "./access-token";
import { RolesGuard } from "./roles.guard";

function setup(requiredRoles: Role[] | undefined, user?: Pick<AccessTokenPayload, "role">) {
  const reflector = { getAllAndOverride: () => requiredRoles } as unknown as Reflector;
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
  return () => new RolesGuard(reflector).canActivate(context);
}

describe("RolesGuard", () => {
  it("allows any authenticated member when the route has no @Roles", () => {
    expect(setup(undefined, { role: "WAITER" })()).toBe(true);
  });

  it("allows a listed role", () => {
    expect(setup(["OWNER", "MANAGER"], { role: "MANAGER" })()).toBe(true);
  });

  it("rejects a role that is not listed (no implicit hierarchy)", () => {
    expect(setup(["MANAGER"], { role: "WAITER" })).toThrow(ForbiddenException);
  });

  it("fails closed when a role-restricted route has no user", () => {
    expect(setup(["OWNER"], undefined)).toThrow(ForbiddenException);
  });
});
