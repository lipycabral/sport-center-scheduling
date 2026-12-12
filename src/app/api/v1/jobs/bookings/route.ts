import { completeFinishedBookings } from "@/modules/bookings/service";
import { assertCron } from "@/shared/http/cron";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  assertCron(req);
  return ok(await completeFinishedBookings());
});
