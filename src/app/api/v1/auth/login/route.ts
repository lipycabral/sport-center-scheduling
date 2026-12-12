import { authCookies, withCookies } from "@/modules/auth/cookies";
import { loginSchema } from "@/modules/auth/schemas";
import { login } from "@/modules/auth/service";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin, clientIp } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { email, password } = loginSchema.parse(await req.json().catch(() => ({})));
  const { user, tokens } = await login(email, password, {
    ip: clientIp(req),
    userAgent: req.headers.get("user-agent") ?? undefined,
  });
  return withCookies(ok({ user }), authCookies(tokens));
});
