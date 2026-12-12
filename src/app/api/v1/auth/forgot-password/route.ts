import { forgotPasswordSchema } from "@/modules/auth/schemas";
import { requestPasswordReset } from "@/modules/auth/service";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin, clientIp } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { email } = forgotPasswordSchema.parse(await req.json().catch(() => ({})));
  await requestPasswordReset(email, { ip: clientIp(req) });
  return ok({ sent: true });
});
