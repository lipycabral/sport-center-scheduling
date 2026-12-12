import type { AuthTokenType } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { randomToken, sha256 } from "@/infrastructure/security/token-hash";
import { badRequest } from "@/shared/errors/app-error";

const TTL_HOURS: Record<AuthTokenType, number> = { EMAIL_VERIFICATION: 24, PASSWORD_RESET: 1, INVITE: 24 * 7 };

export async function createAuthToken(userId: string, type: AuthTokenType): Promise<string> {
  const token = randomToken();
  await prisma.authToken.updateMany({ where: { userId, type, usedAt: null }, data: { usedAt: new Date() } });
  await prisma.authToken.create({
    data: { userId, type, tokenHash: sha256(token), expiresAt: new Date(Date.now() + TTL_HOURS[type] * 3_600_000) },
  });
  return token;
}

export async function consumeAuthToken(token: string, types: AuthTokenType[]): Promise<string> {
  const hash = sha256(token);
  const now = new Date();
  const claimed = await prisma.authToken.updateMany({
    where: { tokenHash: hash, type: { in: types }, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (claimed.count !== 1) throw badRequest("Invalid or expired token");
  const row = await prisma.authToken.findUniqueOrThrow({ where: { tokenHash: hash } });
  return row.userId;
}
