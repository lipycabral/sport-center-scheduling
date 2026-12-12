import { readGuard } from "@/modules/auth/guards";
import { getDaySlots } from "@/modules/availability/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

export const GET = handle<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const ctx = await readGuard(req, "calendar.view");
  const date = new URL(req.url).searchParams.get("date") ?? "";
  return ok(await getDaySlots(ctx.db, parseId((await params).id), date, { timezone: ctx.timezone ?? "America/Sao_Paulo", rules: "admin", allowPast: ctx.permissions.has("bookings.backdate") }));
});
