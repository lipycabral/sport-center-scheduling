import { purgeRateLimits } from "@/infrastructure/security/rate-limit";
import { sendSubscriptionNotices } from "@/modules/subscriptions/notices";
import { assertCron } from "@/shared/http/cron";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  assertCron(req);
  const notices = await sendSubscriptionNotices();
  const purged = await purgeRateLimits(new Date(Date.now() - 2 * 86_400_000));
  return ok({ notices, purgedRateLimits: purged.count });
});
