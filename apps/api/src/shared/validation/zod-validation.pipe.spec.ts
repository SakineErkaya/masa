import { BadRequestException } from "@nestjs/common";
import { loginSchema, registerSchema } from "@repo/shared/auth";
import { describe, expect, it } from "vitest";
import { ZodValidationPipe } from "./zod-validation.pipe";

const validRegister = {
  name: "Ali",
  email: "ali@example.com",
  password: "secret123",
  restaurantName: "Lezzet Durağı",
};

describe("ZodValidationPipe", () => {
  const pipe = new ZodValidationPipe(registerSchema);

  it("returns normalized data: trims names, lowercases email", () => {
    const result = pipe.transform({ ...validRegister, name: "  Ali  ", email: " Ali@Example.COM " });
    expect(result.name).toBe("Ali");
    expect(result.email).toBe("ali@example.com");
  });

  it("never trims passwords", () => {
    expect(pipe.transform({ ...validRegister, password: " secret123 " }).password).toBe(" secret123 ");
  });

  it("strips unknown keys (blocks mass assignment)", () => {
    const result = pipe.transform({ ...validRegister, role: "OWNER" });
    expect(result).not.toHaveProperty("role");
  });

  it("throws 400 with per-field errors and does not echo values", () => {
    const run = () => pipe.transform({ ...validRegister, email: "not-an-email", password: "short" });
    expect(run).toThrow(BadRequestException);
    try {
      run();
    } catch (error) {
      const body = (error as BadRequestException).getResponse() as { errors: Record<string, string[]> };
      expect(Object.keys(body.errors).sort()).toEqual(["email", "password"]);
      expect(JSON.stringify(body)).not.toContain("short");
    }
  });
});

describe("loginSchema", () => {
  it("does not re-apply the signup password policy", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "12345" }).success).toBe(true);
  });

  it("rejects empty and oversized passwords", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x".repeat(129) }).success).toBe(false);
  });
});
