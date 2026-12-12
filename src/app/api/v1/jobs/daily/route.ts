import { purgeRateLimits } from "@/infrastructure/security/rate-limit";
import { completeFinishedBookings } from "@/modules/bookings/service";
import { sendSubscriptionNotices } from "@/modules/subscriptions/notices";
import { assertCron } from "@/shared/http/cron";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  assertCron(req);
  const notices = await sendSubscriptionNotices();
  const bookings = await completeFinishedBookings();
  const purged = await purgeRateLimits(new Date(Date.now() - 2 * 86_400_000));
  return ok({ notices, bookings, purgedRateLimits: purged.count });
});
