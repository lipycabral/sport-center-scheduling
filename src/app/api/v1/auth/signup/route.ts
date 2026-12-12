import { registerTenant } from "@/modules/tenants/signup";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin, clientIp } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  await registerTenant(await req.json().catch(() => ({})), { ip: clientIp(req) });
  return ok({ received: true }, {}, 202);
});
