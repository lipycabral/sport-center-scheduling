import { clearedCookies, withCookies } from "@/modules/auth/cookies";
import { logout } from "@/modules/auth/service";
import { REFRESH_COOKIE } from "@/modules/auth/session";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin, readCookie } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  await logout(readCookie(req, REFRESH_COOKIE));
  return withCookies(ok({ loggedOut: true }), clearedCookies());
});
