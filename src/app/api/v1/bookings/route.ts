import { readGuard, writeGuard } from "@/modules/auth/guards";
import { createBooking, createRecurringBookings, listBookings } from "@/modules/bookings/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  const ctx = await readGuard(req, "bookings.view");
  const { items, ...meta } = await listBookings(ctx, Object.fromEntries(new URL(req.url).searchParams));
  return ok(items, meta);
});

export const POST = handle(async (req) => {
  const ctx = await writeGuard(req, "bookings.create");
  const body = await req.json().catch(() => ({}));
  const recurring = typeof body === "object" && body !== null && "recurrence" in body;
  return ok(await (recurring ? createRecurringBookings(ctx, body) : createBooking(ctx, body)), {}, 201);
});
