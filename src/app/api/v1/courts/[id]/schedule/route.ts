import { writeGuard } from "@/modules/auth/guards";
import { setCourtSchedule } from "@/modules/courts/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

export const PUT = handle<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const ctx = await writeGuard(req, "courts.update");
  const court = await setCourtSchedule(ctx, parseId((await params).id), await req.json().catch(() => null));
  return ok(court.schedules);
});
