import { describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/v1/bookings/route";
import { prisma } from "@/lib/prisma";
import { createBooking, createRecurringBookings, listSeries } from "@/modules/bookings/service";
import { createBlock, createCourt } from "@/modules/courts/service";
import { localToUtc, utcToLocalInput } from "@/shared/utils/time";
import { apiRequest, staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;

async function setup() {
  const s = await staffSession("SUPER_ADMIN");
  const court = await createCourt(s.write("courts.create"), {
    name: "Quadra 01", sportType: "futsal", hourlyPrice: "100", capacity: "", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE",
  });
  return { s, court, w: s.write("bookings.create") };
}
const input = (courtId: string, local: string, recurrence: Record<string, unknown>) => ({
  courtId, startAt: at(local).toISOString(), durationMinutes: 60, customer: { name: "Cliente Fixo", phone: phone() }, recurrence,
});
const localDates = (bookings: { startAt: Date }[]) => bookings.map((b) => utcToLocalInput(b.startAt, TZ));

describe("createRecurringBookings", () => {
  it("weekly books the same weekday and time each week for one customer and one series", async () => {
    const { w, court, s } = await setup();
    const r = await createRecurringBookings(w, input(court.id, "2031-03-13T19:00", { frequency: "WEEKLY", repeats: 3 }));
    expect(localDates(r.bookings)).toEqual(["2031-03-13T19:00", "2031-03-20T19:00", "2031-03-27T19:00", "2031-04-03T19:00"]);
    expect(r.skipped).toEqual([]);
    expect(new Set(r.bookings.map((b) => b.recurrenceGroupId))).toEqual(new Set([r.recurrenceGroupId]));
    expect(new Set(r.bookings.map((b) => b.customerId)).size).toBe(1);
    expect(r.bookings.every((b) => b.status === "CONFIRMED" && b.totalAmount.toString() === "100")).toBe(true);
    const series = await listSeries(s.write("bookings.view"), r.recurrenceGroupId);
    expect(series.map((b) => b.id)).toEqual(r.bookings.map((b) => b.id));
  });

  it("monthly books the same position in the month (1st Thursday) in the following months", async () => {
    const { w, court } = await setup();
    const r = await createRecurringBookings(w, input(court.id, "2031-03-06T20:00", { frequency: "MONTHLY", repeats: 3 }));
    expect(localDates(r.bookings)).toEqual(["2031-03-06T20:00", "2031-04-03T20:00", "2031-05-01T20:00", "2031-06-05T20:00"]);
    expect(r.skipped).toEqual([]);
  });

  it("monthly reports months without the 5th weekday and still books the others", async () => {
    const { w, court } = await setup();
    const r = await createRecurringBookings(w, input(court.id, "2031-07-31T19:00", { frequency: "MONTHLY", repeats: 3 }));
    expect(localDates(r.bookings)).toEqual(["2031-07-31T19:00", "2031-10-30T19:00"]);
    expect(r.skipped).toEqual([
      { date: null, month: "2031-08", reason: "NO_SUCH_DATE" },
      { date: null, month: "2031-09", reason: "NO_SUCH_DATE" },
    ]);
  });

  it("skips a date that is already booked or blocked and books the rest", async () => {
    const { w, court, s } = await setup();
    await createBooking(w, { courtId: court.id, startAt: at("2031-03-20T19:00").toISOString(), durationMinutes: 60, customer: { name: "Outro", phone: phone() } });
    await createBlock(s.write("blocks.manage"), court.id, { startAt: at("2031-03-27T18:00"), endAt: at("2031-03-27T21:00"), reason: "MAINTENANCE" });
    const r = await createRecurringBookings(w, input(court.id, "2031-03-13T19:00", { frequency: "WEEKLY", repeats: 4 }));
    expect(localDates(r.bookings)).toEqual(["2031-03-13T19:00", "2031-04-03T19:00", "2031-04-10T19:00"]);
    expect(r.skipped).toEqual([
      { date: "2031-03-20", month: "2031-03", reason: "CONFLICT" },
      { date: "2031-03-27", month: "2031-03", reason: "BLOCKED" },
    ]);
  });

  it("fails without creating anything when the first date cannot be booked", async () => {
    const { w, court } = await setup();
    await createBooking(w, { courtId: court.id, startAt: at("2031-03-13T19:00").toISOString(), durationMinutes: 60, customer: { name: "Outro", phone: phone() } });
    await expect(createRecurringBookings(w, input(court.id, "2031-03-13T19:00", { frequency: "WEEKLY", repeats: 3 }))).rejects.toMatchObject({ status: 409 });
    expect(await prisma.booking.count({ where: { recurrenceGroupId: { not: null }, courtId: court.id } })).toBe(0);
  });

  it("needs exactly one of customerId or customer", async () => {
    const { w, court } = await setup();
    const withoutCustomer = { ...input(court.id, "2031-03-13T19:00", { frequency: "WEEKLY", repeats: 1 }), customer: undefined };
    await expect(createRecurringBookings(w, withoutCustomer)).rejects.toMatchObject({ status: 422 });
    const both = { ...input(court.id, "2031-03-13T19:00", { frequency: "WEEKLY", repeats: 1 }), customerId: "00000000-0000-4000-8000-000000000000" };
    await expect(createRecurringBookings(w, both)).rejects.toMatchObject({ status: 422 });
  });

  it("validates the number of repeats and the frequency", async () => {
    const { w, court } = await setup();
    for (const recurrence of [{ frequency: "WEEKLY", repeats: 0 }, { frequency: "WEEKLY", repeats: 53 }, { frequency: "DAILY", repeats: 2 }]) {
      await expect(createRecurringBookings(w, input(court.id, "2031-03-13T19:00", recurrence))).rejects.toMatchObject({ status: 422 });
    }
  });

  it("is exposed by the bookings API when the body has a recurrence", async () => {
    const { s, court } = await setup();
    const res = await createRoute(apiRequest("/api/v1/bookings", "POST", s.cookie, input(court.id, "2031-03-13T19:00", { frequency: "WEEKLY", repeats: 2 })), undefined);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.bookings).toHaveLength(3);
    expect(body.data.skipped).toEqual([]);
  });

  it("refuses an unknown series", async () => {
    const { s } = await setup();
    await expect(listSeries(s.write("bookings.view"), "00000000-0000-4000-8000-000000000000")).rejects.toMatchObject({ status: 404 });
  });
});
