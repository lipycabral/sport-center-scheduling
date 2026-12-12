import { createPublicBooking } from "@/modules/public-booking/service";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin, clientIp } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  return ok(await createPublicBooking(req.headers.get("host"), clientIp(req), await req.json().catch(() => ({}))), {}, 201);
});
