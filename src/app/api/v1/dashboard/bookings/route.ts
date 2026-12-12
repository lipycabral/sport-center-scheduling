import { readGuard } from "@/modules/auth/guards";
import { getOverview } from "@/modules/analytics/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  const { period, kpis, charts } = await getOverview(await readGuard(req, "dashboard.view"), Object.fromEntries(new URL(req.url).searchParams));
  return ok({ period, bookings: kpis.bookings, today: kpis.today, futureConfirmed: kpis.futureConfirmed, cancellations: kpis.cancellations, perDay: charts.bookingsPerDay, perHour: charts.bookingsPerHour, status: charts.statusDistribution });
});
