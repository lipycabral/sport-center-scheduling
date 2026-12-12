import { cancelPublicBooking } from "@/modules/public-booking/service";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin, clientIp } from "@/shared/http/request";

export const POST = handle<{ params: Promise<{ token: string }> }>(async (req, { params }) => {
  assertSameOrigin(req);
  return ok(await cancelPublicBooking(req.headers.get("host"), clientIp(req), (await params).token));
});
