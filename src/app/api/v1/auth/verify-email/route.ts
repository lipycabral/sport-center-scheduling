import { tokenSchema } from "@/modules/auth/schemas";
import { verifyEmail } from "@/modules/auth/service";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const { token } = tokenSchema.parse(await req.json().catch(() => ({})));
  await verifyEmail(token);
  return ok({ verified: true });
});
