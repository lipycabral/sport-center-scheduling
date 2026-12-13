import { createPublicBooking, createPublicRecurringBookings } from "@/modules/public-booking/service";
import { handle, ok } from "@/shared/http/handler";
import { assertSameOrigin, clientIp } from "@/shared/http/request";

export const POST = handle(async (req) => {
  assertSameOrigin(req);
  const body = await req.json().catch(() => ({}));
  const recurring = typeof body === "object" && body !== null && "recurrence" in body;
  const create = recurring ? createPublicRecurringBookings : createPublicBooking;
  return ok(await create(req.headers.get("host"), clientIp(req), body), {}, 201);
});
