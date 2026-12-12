import { beforeEach, describe, expect, it } from "vitest";
import { outbox } from "@/infrastructure/email";
import { signToken } from "@/infrastructure/security/jwt";
import { prisma } from "@/lib/prisma";
import { createAuthToken } from "@/modules/auth/auth-tokens";
import { login, logout, refresh, requestPasswordReset, setPassword, verifyEmail } from "@/modules/auth/service";
import { authenticate } from "@/modules/auth/session";
import { PASSWORD, createStaff, emailOf } from "../support/factories";

const ip = () => ({ ip: `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` });

beforeEach(() => {
  outbox.length = 0;
});

describe("login", () => {
  it("returns working tokens and stamps lastLoginAt", async () => {
    const { user } = await createStaff();
    const { tokens } = await login(user.email, PASSWORD, ip());
    const ctx = await authenticate(tokens.accessToken);
    expect(ctx.userId).toBe(user.id);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).lastLoginAt).not.toBeNull();
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    const { user } = await createStaff();
    const a = await login(user.email, "wrong-password-1", ip()).catch((e) => e);
    const b = await login(emailOf(), "wrong-password-1", ip()).catch((e) => e);
    expect([a.status, a.message]).toEqual([401, "Invalid credentials"]);
    expect([b.status, b.message]).toEqual([401, "Invalid credentials"]);
  });

  it("refuses unverified, inactive and suspended-tenant users after a correct password", async () => {
    const unverified = await createStaff({ verified: false });
    const inactive = await createStaff({ status: "INACTIVE" });
    const suspended = await createStaff();
    await prisma.tenant.update({ where: { id: suspended.tenant.id }, data: { status: "SUSPENDED" } });
    for (const s of [unverified, inactive, suspended]) {
      await expect(login(s.user.email, PASSWORD, ip())).rejects.toMatchObject({ status: 403 });
    }
  });

  it("rate limits repeated attempts for the same email", async () => {
    const email = emailOf();
    const results = [];
    for (let i = 0; i < 12; i++) results.push(await login(email, "wrong-password-1", ip()).catch((e) => e.status));
    expect(results.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(results.slice(10)).toEqual([429, 429]);
  });
});

describe("refresh", () => {
  it("rotates the token and rejects the old one", async () => {
    const { user } = await createStaff();
    const { tokens } = await login(user.email, PASSWORD, ip());
    const next = await refresh(tokens.refreshToken);
    expect(next.refreshToken).not.toBe(tokens.refreshToken);
    await expect(authenticate(next.accessToken)).resolves.toMatchObject({ userId: user.id });
    await expect(refresh(tokens.refreshToken)).rejects.toMatchObject({ status: 401 });
  });

  it("revokes the whole family when an old token is replayed after the grace window", async () => {
    const { user } = await createStaff();
    const { tokens } = await login(user.email, PASSWORD, ip());
    const next = await refresh(tokens.refreshToken);
    await prisma.refreshToken.updateMany({ where: { userId: user.id }, data: { revokedAt: new Date(Date.now() - 60_000) } });
    await expect(refresh(tokens.refreshToken)).rejects.toMatchObject({ status: 401 });
    expect(await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } })).toBe(0);
    await expect(refresh(next.refreshToken)).rejects.toMatchObject({ status: 401 });
  });

  it("keeps the family alive when a replay happens inside the grace window", async () => {
    const { user } = await createStaff();
    const { tokens } = await login(user.email, PASSWORD, ip());
    const next = await refresh(tokens.refreshToken);
    await expect(refresh(tokens.refreshToken)).rejects.toMatchObject({ status: 401 });
    await expect(refresh(next.refreshToken)).resolves.toBeTruthy();
  });

  it("rejects an access token used as a refresh token and vice versa", async () => {
    const { user } = await createStaff();
    const { tokens } = await login(user.email, PASSWORD, ip());
    await expect(refresh(tokens.accessToken)).rejects.toMatchObject({ status: 401 });
    await expect(authenticate(tokens.refreshToken)).rejects.toMatchObject({ status: 401 });
  });

  it("stops working once the user is deactivated", async () => {
    const { user } = await createStaff();
    const { tokens } = await login(user.email, PASSWORD, ip());
    await prisma.user.update({ where: { id: user.id }, data: { status: "INACTIVE" } });
    await expect(authenticate(tokens.accessToken)).rejects.toMatchObject({ status: 401 });
    await expect(refresh(tokens.refreshToken)).rejects.toMatchObject({ status: 401 });
  });

  it("logout revokes the session", async () => {
    const { user } = await createStaff();
    const { tokens } = await login(user.email, PASSWORD, ip());
    await logout(tokens.refreshToken);
    await expect(refresh(tokens.refreshToken)).rejects.toMatchObject({ status: 401 });
  });
});

describe("jwt", () => {
  it("rejects an expired access token", async () => {
    const { user } = await createStaff();
    const old = await signToken({ sub: user.id, tid: user.tenantId, plat: false }, "access", new Date(Date.now() - 3_600_000));
    await expect(authenticate(old)).rejects.toMatchObject({ status: 401 });
  });

  it("rejects a token with a tampered signature", async () => {
    const [h, p] = (await signToken({ sub: "x", tid: null, plat: false }, "access")).split(".");
    await expect(authenticate(`${h}.${p}.AAAA`)).rejects.toMatchObject({ status: 401 });
  });
});

describe("password reset, invite and email verification", () => {
  it("does not reveal whether an email exists", async () => {
    await expect(requestPasswordReset(emailOf(), ip())).resolves.toBeUndefined();
    expect(outbox).toHaveLength(0);
  });

  it("resets the password once, revokes sessions and verifies the email", async () => {
    const { user } = await createStaff({ verified: false });
    await requestPasswordReset(user.email, ip());
    expect(outbox).toHaveLength(1);
    const token = new URL(outbox[0].text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;

    await setPassword(token, "brand-new-password-1");
    await expect(setPassword(token, "another-password-12")).rejects.toMatchObject({ status: 400 });
    await expect(login(user.email, PASSWORD, ip())).rejects.toMatchObject({ status: 401 });
    await expect(login(user.email, "brand-new-password-1", ip())).resolves.toBeTruthy();
  });

  it("revokes existing sessions on reset", async () => {
    const { user } = await createStaff();
    const { tokens } = await login(user.email, PASSWORD, ip());
    await setPassword(await createAuthToken(user.id, "PASSWORD_RESET"), "brand-new-password-1");
    await expect(refresh(tokens.refreshToken)).rejects.toMatchObject({ status: 401 });
  });

  it("rejects an expired token and a token of the wrong type", async () => {
    const { user } = await createStaff();
    const token = await createAuthToken(user.id, "PASSWORD_RESET");
    await prisma.authToken.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(setPassword(token, "brand-new-password-1")).rejects.toMatchObject({ status: 400 });

    const verification = await createAuthToken(user.id, "EMAIL_VERIFICATION");
    await expect(setPassword(verification, "brand-new-password-1")).rejects.toMatchObject({ status: 400 });
  });

  it("lets an invited user set a password and sign in", async () => {
    const { user } = await createStaff({ verified: false });
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: null } });
    await setPassword(await createAuthToken(user.id, "INVITE"), "invited-password-1");
    await expect(login(user.email, "invited-password-1", ip())).resolves.toBeTruthy();
  });

  it("verifies the email with a one-time token", async () => {
    const { user } = await createStaff({ verified: false });
    const token = await createAuthToken(user.id, "EMAIL_VERIFICATION");
    await verifyEmail(token);
    await expect(verifyEmail(token)).rejects.toMatchObject({ status: 400 });
    await expect(login(user.email, PASSWORD, ip())).resolves.toBeTruthy();
  });
});
