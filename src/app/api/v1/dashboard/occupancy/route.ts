import { readGuard } from "@/modules/auth/guards";
import { getOverview } from "@/modules/analytics/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  const { period, kpis, charts } = await getOverview(await readGuard(req, "dashboard.view"), Object.fromEntries(new URL(req.url).searchParams));
  return ok({ period, occupancy: kpis.occupancy, courts: charts.courts.map((c) => ({ courtId: c.courtId, court: c.court, bookings: c.bookings, bookedMinutes: c.bookedMinutes, availableMinutes: c.availableMinutes, occupancy: c.occupancy })) });
});
