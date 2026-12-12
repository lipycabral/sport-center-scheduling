import { setPasswordSchema } from "@/modules/auth/schemas";
import { setPassword } from "@/modules/auth/service";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { token, password } = setPasswordSchema.parse(await req.json().catch(() => ({})));
  await setPassword(token, password);
  return ok({ updated: true });
});
