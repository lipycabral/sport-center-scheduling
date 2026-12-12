import { readGuard, writeGuard } from "@/modules/auth/guards";
import { createBooking, listBookings } from "@/modules/bookings/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  const ctx = await readGuard(req, "bookings.view");
  const { items, ...meta } = await listBookings(ctx, Object.fromEntries(new URL(req.url).searchParams));
  return ok(items, meta);
});

export const POST = handle(async (req) => {
  const ctx = await writeGuard(req, "bookings.create");
  return ok(await createBooking(ctx, await req.json().catch(() => ({}))), {}, 201);
});
