import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/v1/public/bookings/route";
import { prisma } from "@/lib/prisma";
import { createBooking } from "@/modules/bookings/service";
import { createBlock, createCourt } from "@/modules/courts/service";
import { createPublicRecurringBookings, getPublicSeries } from "@/modules/public-booking/service";
import { localToUtc } from "@/shared/utils/time";
import { freshIp, staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const D = "2031-04-14";
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;

async function setup(settings: Record<string, unknown> = {}) {
  const s = await staffSession("SUPER_ADMIN");
  const host = `${randomUUID().slice(0, 8)}.example.com`;
  await prisma.tenantDomain.create({ data: { tenantId: s.tenant.id, domain: host, status: "ACTIVE", verifiedAt: new Date() } });
  await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { maxAdvanceDays: 5000, minAdvanceMinutes: 0, maxActiveBookingsPerPhone: 20, ...settings } });
  const court = await createCourt(s.write("courts.create"), { name: "Quadra 1", sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 60, bufferMinutes: 0, status: "ACTIVE" });
  return { s, host, court };
}
const body = (courtId: string, local: string, recurrence: Record<string, unknown>) => ({
  courtId, startAt: at(local).toISOString(), customer: { name: "Maria Souza", phone: phone() }, recurrence,
});

describe("public recurring bookings", () => {
  it("books the same weekday and time every week in one series the customer can list", async () => {
    const { host, court } = await setup();
    const r = await createPublicRecurringBookings(host, freshIp(), body(court.id, `${D}T19:00`, { frequency: "WEEKLY", repeats: 2 }));
    expect(r.count).toBe(3);
    expect(r.skipped).toEqual([]);
    const series = await getPublicSeries(r.groupId);
    expect(series.bookings.map((b) => b.startAt.toISOString())).toEqual(["2031-04-14", "2031-04-21", "2031-04-28"].map((d) => at(`${d}T19:00`).toISOString()));
    expect(series.bookings[0].token).toBe(r.token);
    expect(await prisma.booking.count({ where: { recurrenceGroupId: r.groupId, source: "PUBLIC" } })).toBe(3);
  });

  it("lists only the bookings of the requested series, in date order", async () => {
    const { host, court } = await setup();
    const a = await createPublicRecurringBookings(host, freshIp(), body(court.id, `${D}T19:00`, { frequency: "WEEKLY", repeats: 2 }));
    const b = await createPublicRecurringBookings(host, freshIp(), body(court.id, `${D}T20:00`, { frequency: "WEEKLY", repeats: 1 }));
    const first = await getPublicSeries(a.groupId);
    const second = await getPublicSeries(b.groupId);
    expect(first.bookings).toHaveLength(3);
    expect(second.bookings).toHaveLength(2);
    expect(second.bookings.map((x) => x.token)).not.toContain(first.bookings[0].token);
    const times = first.bookings.map((x) => x.startAt.getTime());
    expect(times).toEqual([...times].sort((x, y) => x - y));
    expect(first).toMatchObject({ court: "Quadra 1", customerName: "Maria Souza" });
  });

  it("monthly keeps the position in the month and reports months without it", async () => {
    const { host, court } = await setup();
    const r = await createPublicRecurringBookings(host, freshIp(), body(court.id, `2031-07-31T19:00`, { frequency: "MONTHLY", repeats: 3 }));
    expect(r.count).toBe(2);
    expect(r.skipped).toEqual([
      { date: null, month: "2031-08", reason: "NO_SUCH_DATE" },
      { date: null, month: "2031-09", reason: "NO_SUCH_DATE" },
    ]);
  });

  it("stops at the active bookings limit of the phone and reports the rest", async () => {
    const { host, court } = await setup({ maxActiveBookingsPerPhone: 3 });
    const r = await createPublicRecurringBookings(host, freshIp(), body(court.id, `${D}T19:00`, { frequency: "WEEKLY", repeats: 5 }), at("2031-04-01T08:00"));
    expect(r.count).toBe(3);
    expect(r.skipped.map((s) => s.reason)).toEqual(["LIMIT", "LIMIT", "LIMIT"]);
  });

  it("skips a taken or blocked date and books the others", async () => {
    const { host, court, s } = await setup();
    await createBooking(s.write("bookings.create"), { courtId: court.id, startAt: at("2031-04-21T19:00").toISOString(), durationMinutes: 60, customer: { name: "Outro", phone: phone() } });
    await createBlock(s.write("blocks.manage"), court.id, { startAt: at("2031-04-28T18:00"), endAt: at("2031-04-28T21:00"), reason: "MAINTENANCE" });
    const r = await createPublicRecurringBookings(host, freshIp(), body(court.id, `${D}T19:00`, { frequency: "WEEKLY", repeats: 3 }));
    expect(r.count).toBe(2);
    expect(r.skipped).toEqual([
      { date: "2031-04-21", month: "2031-04", reason: "CONFLICT" },
      { date: "2031-04-28", month: "2031-04", reason: "BLOCKED" },
    ]);
  });

  it("reports dates beyond the maximum advance as too far, not as taken", async () => {
    const { host, court } = await setup({ maxAdvanceDays: 10 });
    const r = await createPublicRecurringBookings(host, freshIp(), body(court.id, `${D}T19:00`, { frequency: "WEEKLY", repeats: 2 }), at("2031-04-08T08:00"));
    expect(r.count).toBe(1);
    expect(r.skipped).toEqual([
      { date: "2031-04-21", month: "2031-04", reason: "TOO_FAR" },
      { date: "2031-04-28", month: "2031-04", reason: "TOO_FAR" },
    ]);
  });

  it("creates nothing when the first date is unavailable", async () => {
    const { host, court, s } = await setup();
    await createBooking(s.write("bookings.create"), { courtId: court.id, startAt: at(`${D}T19:00`).toISOString(), durationMinutes: 60, customer: { name: "Outro", phone: phone() } });
    await expect(createPublicRecurringBookings(host, freshIp(), body(court.id, `${D}T19:00`, { frequency: "WEEKLY", repeats: 2 }))).rejects.toMatchObject({ status: 409 });
    expect(await prisma.booking.count({ where: { courtId: court.id, recurrenceGroupId: { not: null } } })).toBe(0);
  });

  it("caps the repeats for customers at 8", async () => {
    const { host, court } = await setup();
    for (const repeats of [0, 9]) {
      await expect(createPublicRecurringBookings(host, freshIp(), body(court.id, `${D}T19:00`, { frequency: "WEEKLY", repeats }))).rejects.toMatchObject({ status: 422 });
    }
  });

  it("is available through the public API and an unknown series is a 404", async () => {
    const { host, court } = await setup();
    const req = new Request("http://localhost:3000/api/v1/public/bookings", {
      method: "POST",
      headers: { host, origin: `http://${host}`, "content-type": "application/json", "x-forwarded-for": freshIp() },
      body: JSON.stringify(body(court.id, `${D}T19:00`, { frequency: "WEEKLY", repeats: 1 })),
    });
    const res = await createRoute(req, undefined);
    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data.count).toBe(2);
    expect((await getPublicSeries(data.groupId)).bookings).toHaveLength(2);
    await expect(getPublicSeries("not-a-uuid")).rejects.toMatchObject({ status: 404 });
    await expect(getPublicSeries(randomUUID())).rejects.toMatchObject({ status: 404 });
  });
});
