import { describe, expect, it } from "vitest";
import { validateEnv } from "./env";

const base = {
  APP_DATABASE_URL: "postgresql://app@localhost/masa",
  SYSTEM_DATABASE_URL: "postgresql://system@localhost/masa",
  JWT_SECRET: "x".repeat(32),
};
const r2 = {
  STORAGE_DRIVER: "r2",
  R2_ACCOUNT_ID: "account",
  R2_ACCESS_KEY_ID: "key",
  R2_SECRET_ACCESS_KEY: "secret",
  R2_BUCKET: "masa",
  R2_PUBLIC_URL: "https://images.example.com",
};

const proxy = { PROXY_SECRET: "p".repeat(32) };
const mail = { MAIL_DRIVER: "resend", RESEND_API_KEY: "re_test", WEB_URL: "https://masa.example.com" };

describe("validateEnv storage settings", () => {
  it("uses the disk when nothing is set", () => {
    expect(validateEnv(base).STORAGE_DRIVER).toBe("disk");
  });

  it("names the missing R2 variable", () => {
    expect(() => validateEnv({ ...base, ...r2, R2_BUCKET: undefined })).toThrow("R2_BUCKET");
  });

  it("refuses the disk in production, where files would be lost on every deploy", () => {
    expect(() => validateEnv({ ...base, NODE_ENV: "production" })).toThrow("STORAGE_DRIVER");
    expect(validateEnv({ ...base, ...r2, ...proxy, ...mail, NODE_ENV: "production" }).STORAGE_DRIVER).toBe("r2");
  });
});

describe("validateEnv rate limit settings", () => {
  it("needs the proxy secret in production, where every visitor arrives through the web server", () => {
    expect(() => validateEnv({ ...base, ...r2, ...mail, NODE_ENV: "production" })).toThrow("PROXY_SECRET");
    expect(() => validateEnv({ ...base, PROXY_SECRET: "short" })).toThrow("PROXY_SECRET");
    expect(validateEnv(base).PROXY_SECRET).toBeUndefined();
  });
});

describe("validateEnv mail settings", () => {
  const production = { ...base, ...r2, ...proxy, NODE_ENV: "production" };

  it("catches mail in Mailpit by default", () => {
    expect(validateEnv(base).MAIL_DRIVER).toBe("mailpit");
  });

  it("needs the Resend key with the Resend driver", () => {
    expect(() => validateEnv({ ...base, MAIL_DRIVER: "resend" })).toThrow("RESEND_API_KEY");
  });

  it("sends real mail to the real web address in production", () => {
    expect(() => validateEnv({ ...production, ...mail, MAIL_DRIVER: "mailpit" })).toThrow("MAIL_DRIVER");
    expect(() => validateEnv({ ...production, ...mail, WEB_URL: undefined })).toThrow("WEB_URL");
    expect(validateEnv({ ...production, ...mail }).WEB_URL).toBe("https://masa.example.com");
  });
});

describe("validateEnv live update settings", () => {
  it("allows the local web app by default and reads a comma separated list", () => {
    expect(validateEnv(base).WEB_ORIGINS).toEqual(["http://localhost:3000"]);
    expect(validateEnv({ ...base, WEB_ORIGINS: "https://masa.app, http://192.168.1.5:3000" }).WEB_ORIGINS).toEqual([
      "https://masa.app",
      "http://192.168.1.5:3000",
    ]);
  });

  it("refuses an origin that isn't an address", () => {
    expect(() => validateEnv({ ...base, WEB_ORIGINS: "masa.app" })).toThrow("WEB_ORIGINS");
  });
});
