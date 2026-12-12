import { authCookies, clearedCookies, withCookies } from "@/modules/auth/cookies";
import { refresh } from "@/modules/auth/service";
import { REFRESH_COOKIE } from "@/modules/auth/session";
import { AppError, unauthorized } from "@/shared/errors/app-error";
import { fail, handle, ok } from "@/shared/http/handler";
import { assertSameOrigin, clientIp, readCookie } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const token = readCookie(req, REFRESH_COOKIE);
  if (!token) throw unauthorized();
  try {
    const tokens = await refresh(token, { ip: clientIp(req), userAgent: req.headers.get("user-agent") ?? undefined });
    return withCookies(ok({ refreshed: true }), authCookies(tokens));
  } catch (err) {
    if (err instanceof AppError && err.status === 401) return withCookies(fail(err), clearedCookies());
    throw err;
  }
});
