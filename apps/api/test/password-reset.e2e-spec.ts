import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { Mailer } from "../src/shared/mail/mailer";
import { SystemPrismaService } from "../src/shared/prisma/system-prisma.service";
import { createTestApp, getCookie, resetDatabase, seedOwner } from "./helpers";
import type { MemoryMailer } from "./memory-mailer";

describe("password reset", () => {
  let app: INestApplication;
  let mailer: MemoryMailer;
  let owner: Awaited<ReturnType<typeof seedOwner>>;
  const http = () => request(app.getHttpServer());
  const forgot = (email: string) => http().post("/api/auth/password/forgot").send({ email });
  const reset = (token: string, password = "newsecret1") =>
    http().post("/api/auth/password/reset").send({ token, password });
  const login = (password: string) => http().post("/api/auth/login").send({ email: owner.email, password });

  // Asks for a link and returns the token from the mail, as the user would click it
  const requestToken = async () => {
    mailer.sent.length = 0;
    await forgot(owner.email).expect(204);
    const mail = await mailer.waitFor(owner.email);
    const token = /\/reset-password#([\w-]+)/.exec(mail.text)?.[1];
    if (!token) throw new Error("No link in the mail");
    return token;
  };

  beforeAll(async () => {
    app = await createTestApp();
    mailer = app.get(Mailer);
  });

  beforeEach(async () => {
    await resetDatabase();
    mailer.sent.length = 0;
    owner = await seedOwner(app);
  });

  afterAll(async () => {
    await app.close();
  });

  it("answers an unknown e-mail the same way and sends nothing", async () => {
    await forgot("nobody@example.com").expect(204);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(mailer.sent).toEqual([]);
  });

  it("mails a link that sets a new password", async () => {
    // Same normalization as login: case and spaces don't matter
    await forgot(`  ${owner.email.toUpperCase()} `).expect(204);
    const mail = await mailer.waitFor(owner.email);
    expect(mail.subject).toContain("parola");
    expect(mail.html).toContain("/reset-password#");
    const token = /#([\w-]+)/.exec(mail.text)?.[1] ?? "";

    await reset(token).expect(204);
    await login(owner.password).expect(401);
    await login("newsecret1").expect(200);
  });

  it("stores only a hash of the token", async () => {
    const token = await requestToken();
    const rows = await app.get(SystemPrismaService).passwordResetToken.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.tokenHash).not.toContain(token);
  });

  it("signs the user out everywhere", async () => {
    const refresh = getCookie(await login(owner.password).expect(200), "refresh_token");
    await reset(await requestToken()).expect(204);
    await http().post("/api/auth/refresh").set("Cookie", `refresh_token=${refresh?.value}`).expect(401);
  });

  it("works once", async () => {
    const token = await requestToken();
    await reset(token).expect(204);
    const res = await reset(token, "another12").expect(400);
    expect(res.body.message).toContain("Yeni bir bağlantı");
    await login("newsecret1").expect(200);
  });

  it("lets only the newest link work", async () => {
    const older = await requestToken();
    const newer = await requestToken();
    await reset(older).expect(400);
    await reset(newer).expect(204);
  });

  it("refuses an expired link", async () => {
    const token = await requestToken();
    await app.get(SystemPrismaService).passwordResetToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await reset(token).expect(400);
    await login(owner.password).expect(200);
  });

  it("refuses an unknown token and a short password", async () => {
    await reset("x".repeat(43)).expect(400);
    await reset(await requestToken(), "short").expect(400);
  });
});
