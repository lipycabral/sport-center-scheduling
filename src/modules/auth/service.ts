import { randomUUID } from "node:crypto";
import { hashPassword, verifyPassword } from "@/infrastructure/security/password";
import { rateLimit } from "@/infrastructure/security/rate-limit";
import { REFRESH_TTL_SECONDS, signToken, verifyToken } from "@/infrastructure/security/jwt";
import { sha256 } from "@/infrastructure/security/token-hash";
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "@/shared/errors/app-error";
import { consumeAuthToken, createAuthToken } from "./auth-tokens";
import { sendPasswordResetEmail, sendVerificationEmail } from "./emails";

export type Tokens = { accessToken: string; refreshToken: string };
type Meta = { ip?: string; userAgent?: string };

const REUSE_GRACE_MS = 10_000;

async function issueTokens(
  user: { id: string; tenantId: string | null; isPlatformAdmin: boolean },
  familyId: string,
  meta: Meta,
): Promise<{ tokens: Tokens; refreshId: string }> {
  const base = { sub: user.id, tid: user.tenantId, plat: user.isPlatformAdmin };
  const refreshId = randomUUID();
  const [accessToken, refreshToken] = await Promise.all([
    signToken(base, "access"),
    signToken({ ...base, fam: familyId, jti: refreshId }, "refresh"),
  ]);
  await prisma.refreshToken.create({
    data: {
      id: refreshId,
      userId: user.id,
      familyId,
      tokenHash: sha256(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
      userAgent: meta.userAgent?.slice(0, 255),
      ip: meta.ip,
    },
  });
  return { tokens: { accessToken, refreshToken }, refreshId };
}

async function assertCanSignIn(user: {
  status: string;
  emailVerifiedAt: Date | null;
  tenantId: string | null;
}) {
  if (user.status !== "ACTIVE") throw forbidden("Account disabled");
  if (!user.emailVerifiedAt) throw forbidden("Email not verified");
  if (user.tenantId) {
    const tenant = await prisma.tenant.findUnique({ where: { id: user.tenantId }, select: { status: true } });
    if (tenant?.status !== "ACTIVE") throw forbidden("Establishment suspended");
  }
}

export async function login(email: string, password: string, meta: Meta = {}) {
  await rateLimit(`login:ip:${meta.ip ?? "unknown"}`, 30, 900);
  await rateLimit(`login:email:${email}`, 10, 900);

  const user = await prisma.user.findUnique({ where: { email } });
  const valid = await verifyPassword(user?.passwordHash, password);
  if (!user || !valid) throw unauthorized("Invalid credentials");
  await assertCanSignIn(user);

  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const { tokens } = await issueTokens(user, randomUUID(), meta);
  return { tokens, user: { id: user.id, name: user.name, email: user.email, tenantId: user.tenantId } };
}

export async function refresh(refreshToken: string, meta: Meta = {}): Promise<Tokens> {
  const payload = await verifyToken(refreshToken, "refresh");
  if (!payload?.fam) throw unauthorized();

  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) } });
  if (!row || row.userId !== payload.sub) throw unauthorized();

  if (row.revokedAt) {
    if (Date.now() - row.revokedAt.getTime() > REUSE_GRACE_MS) {
      await prisma.refreshToken.updateMany({
        where: { familyId: row.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    throw unauthorized();
  }

  const claimed = await prisma.refreshToken.updateMany({
    where: { id: row.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (claimed.count !== 1) throw unauthorized();

  const user = await prisma.user.findUnique({ where: { id: row.userId } });
  if (!user) throw unauthorized();
  await assertCanSignIn(user).catch(() => {
    throw unauthorized();
  });

  const { tokens, refreshId } = await issueTokens(user, row.familyId, meta);
  await prisma.refreshToken.update({ where: { id: row.id }, data: { replacedById: refreshId } });
  return tokens;
}

export async function logout(refreshToken: string | undefined) {
  if (!refreshToken) return;
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) } });
  if (!row) return;
  await prisma.refreshToken.updateMany({
    where: { familyId: row.familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPasswordReset(email: string, meta: Meta = {}) {
  await rateLimit(`forgot:ip:${meta.ip ?? "unknown"}`, 10, 3600);
  await rateLimit(`forgot:email:${email}`, 3, 3600);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.status !== "ACTIVE") return;
  await sendPasswordResetEmail(user.email, user.name, await createAuthToken(user.id, "PASSWORD_RESET"));
}

export async function setPassword(token: string, password: string) {
  const userId = await consumeAuthToken(token, ["PASSWORD_RESET", "INVITE"]);
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(password), emailVerifiedAt: now },
    }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
  ]);
}

export async function verifyEmail(token: string) {
  const userId = await consumeAuthToken(token, ["EMAIL_VERIFICATION"]);
  await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
}

export async function resendVerification(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.emailVerifiedAt) return;
  await sendVerificationEmail(user.email, user.name, await createAuthToken(user.id, "EMAIL_VERIFICATION"));
}
