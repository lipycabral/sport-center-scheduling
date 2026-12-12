import { prisma } from "@/lib/prisma";
import { rateLimited } from "@/shared/errors/app-error";

export async function rateLimit(key: string, limit: number, windowSeconds: number, now = new Date()) {
  const windowMs = windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits (key, window_start, count) VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
    RETURNING count`;
  if (rows[0].count > limit) throw rateLimited();
}

export async function purgeRateLimits(olderThan: Date) {
  return prisma.rateLimit.deleteMany({ where: { windowStart: { lt: olderThan } } });
}
