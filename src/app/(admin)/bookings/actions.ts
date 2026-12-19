"use server";

import { runAction } from "@/modules/auth/action";
import { cancelBooking, createBooking, createRecurringBookings, setBookingStatus, updateBooking } from "@/modules/bookings/service";
import { parseId } from "@/shared/utils/ids";
import { localToUtc } from "@/shared/utils/time";
import { encodeSkipped } from "@/shared/utils/recurrence-labels";

const text = (form: FormData, key: string) => String(form.get(key) ?? "");
const instant = (form: FormData, tz: string) => localToUtc(`${text(form, "date")}T${text(form, "time")}`, tz)?.toISOString() ?? "";
const back = (id: string, query: string) => `/bookings/${id}?${query}`;

export async function createBookingAction(form: FormData) {
  const fields = (tz: string) => ({
    courtId: text(form, "courtId"),
    startAt: instant(form, tz),
    durationMinutes: text(form, "durationMinutes"),
    totalAmount: text(form, "totalAmount") || undefined,
    notes: text(form, "notes"),
    ...(text(form, "customerId")
      ? { customerId: text(form, "customerId") }
      : { customer: { name: text(form, "customerName"), phone: text(form, "customerPhone"), email: text(form, "customerEmail") } }),
  });
  const frequency = text(form, "recurrence");
  const failed = (err: { code: string }) => `/calendar?view=week&error=${err.code}`;

  if (frequency === "WEEKLY" || frequency === "MONTHLY") {
    await runAction(
      ["bookings.create"],
      (ctx) => createRecurringBookings(ctx, { ...fields(ctx.timezone ?? "America/Sao_Paulo"), recurrence: { frequency, repeats: text(form, "repeats") } }),
      (result) => `/bookings/series/${result.recurrenceGroupId}?ok=created${result.skipped.length ? `&skipped=${encodeSkipped(result.skipped)}` : ""}`,
      failed,
    );
  }
  await runAction(["bookings.create"], (ctx) => createBooking(ctx, fields(ctx.timezone ?? "America/Sao_Paulo")), (booking) => back(booking.id, "ok=created"), failed);
}

export async function updateBookingAction(form: FormData) {
  const id = parseId(text(form, "id"));
  await runAction(
    ["bookings.update"],
    (ctx) =>
      updateBooking(ctx, id, {
        courtId: text(form, "courtId"),
        startAt: instant(form, ctx.timezone ?? "America/Sao_Paulo"),
        durationMinutes: text(form, "durationMinutes"),
        totalAmount: text(form, "totalAmount") || undefined,
        notes: text(form, "notes"),
      }),
    () => back(id, "ok=updated"),
    (err) => back(id, `error=${err.code}`),
  );
}

export async function cancelBookingAction(form: FormData) {
  const id = parseId(text(form, "id"));
  await runAction(["bookings.cancel"], (ctx) => cancelBooking(ctx, id, { reason: text(form, "reason") }), () => back(id, "ok=cancelled"), (err) => back(id, `error=${err.code}`));
}

export async function setStatusAction(form: FormData) {
  const id = parseId(text(form, "id"));
  await runAction(["bookings.update"], (ctx) => setBookingStatus(ctx, id, { status: text(form, "status") }), () => back(id, "ok=status"), (err) => back(id, `error=${err.code}`));
}
