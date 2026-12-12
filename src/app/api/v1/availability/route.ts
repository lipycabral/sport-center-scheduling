import { readGuard } from "@/modules/auth/guards";
import { getDaySlotsForAllCourts } from "@/modules/availability/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  const ctx = await readGuard(req, "calendar.view");
  const date = new URL(req.url).searchParams.get("date") ?? "";
  return ok(await getDaySlotsForAllCourts(ctx.db, date, { timezone: ctx.timezone ?? "America/Sao_Paulo", rules: "admin", allowPast: ctx.permissions.has("bookings.backdate") }));
});
