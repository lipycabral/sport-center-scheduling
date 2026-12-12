import { writeGuard } from "@/modules/auth/guards";
import { setBookingStatus } from "@/modules/bookings/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

export const POST = handle<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const ctx = await writeGuard(req, "bookings.update");
  return ok(await setBookingStatus(ctx, parseId((await params).id), await req.json().catch(() => ({}))));
});
