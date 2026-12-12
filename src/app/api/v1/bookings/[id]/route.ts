import { readGuard, writeGuard } from "@/modules/auth/guards";
import { getBooking, updateBooking } from "@/modules/bookings/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle<Ctx>(async (req, { params }) => {
  const ctx = await readGuard(req, "bookings.view");
  return ok(await getBooking(ctx, parseId((await params).id)));
});

export const PATCH = handle<Ctx>(async (req, { params }) => {
  const ctx = await writeGuard(req, "bookings.update");
  return ok(await updateBooking(ctx, parseId((await params).id), await req.json().catch(() => ({}))));
});
