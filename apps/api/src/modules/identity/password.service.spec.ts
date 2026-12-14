import { describe, expect, it } from "vitest";
import { PasswordService } from "./password.service";

describe("PasswordService", () => {
  const passwords = new PasswordService();

  it("hashes with argon2id and never stores the plain password", async () => {
    const hashed = await passwords.hash("secret123");
    expect(hashed.startsWith("$argon2id$")).toBe(true);
    expect(hashed).not.toContain("secret123");
  });

  it("salts every hash, so the same password hashes differently", async () => {
    expect(await passwords.hash("secret123")).not.toBe(await passwords.hash("secret123"));
  });

  it("verifies the right password and rejects a wrong one", async () => {
    const hashed = await passwords.hash("secret123");
    expect(await passwords.verify(hashed, "secret123")).toBe(true);
    expect(await passwords.verify(hashed, "secret124")).toBe(false);
  });

  it("returns false for a missing user (after running a dummy verify)", async () => {
    expect(await passwords.verify(null, "secret123")).toBe(false);
  });
});
