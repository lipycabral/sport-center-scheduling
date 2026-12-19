import { describe, expect, it } from "vitest";
import { createBooking, cancelBooking } from "@/modules/bookings/service";
import { buildGrid } from "@/modules/calendar/grid";
import { getCalendar } from "@/modules/calendar/service";
import { prisma } from "@/lib/prisma";
import { createBlock, createCourt, setCourtSchedule } from "@/modules/courts/service";
import { localToUtc, weekdayOf } from "@/shared/utils/time";
import { bookingData, createCustomer } from "../support/factories";
import { staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
const courtInput = (name: string) => ({ name, sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE" });

async function setup() {
  const s = await staffSession("SUPER_ADMIN");
  const a = await createCourt(s.write("courts.create"), courtInput("Alfa"));
  const b = await createCourt(s.write("courts.create"), courtInput("Beta"));
  const book = (courtId: string, local: string, name = "Cliente Um") =>
    createBooking(s.write("bookings.create"), { courtId, startAt: at(local).toISOString(), durationMinutes: 60, customer: { name, phone: phone() } });
  return { s, a, b, book, view: s.write("calendar.view") };
}

describe("getCalendar", () => {
  it("day view has one column per active court with bookings and blocks placed in local minutes", async () => {
    const { s, a, b, book, view } = await setup();
    await book(a.id, "2031-06-10T09:00", "Ana Souza");
    await createBlock(s.write("blocks.manage"), b.id, { startAt: at("2031-06-10T10:00"), endAt: at("2031-06-10T12:00"), reason: "MAINTENANCE" });
    const cal = await getCalendar(view, { view: "day", date: "2031-06-10" });
    expect([cal.first, cal.last]).toEqual(["2031-06-10", "2031-06-10"]);
    expect(cal.columns.map((c) => c.label)).toEqual(["Alfa", "Beta"]);
    expect(cal.columns[0].items).toMatchObject([{ kind: "booking", startMin: 540, endMin: 600, label: "Ana Souza", status: "CONFIRMED" }]);
    expect(cal.columns[1].items).toMatchObject([{ kind: "block", startMin: 600, endMin: 720 }]);
    const grid = buildGrid(cal.columns);
    expect(grid.cells[(540 - grid.rows[0]) / 30][0]).toMatchObject({ kind: "item", rowSpan: 2 });
  });

  it("hides cancelled bookings by default and shows them with the status filter", async () => {
    const { a, book, s, view } = await setup();
    const b = await book(a.id, "2031-06-10T09:00");
    await book(a.id, "2031-06-10T11:00");
    await cancelBooking(s.write("bookings.cancel"), b.id, { reason: "teste" });
    expect((await getCalendar(view, { view: "day", date: "2031-06-10" })).columns[0].items).toHaveLength(1);
    const cancelled = await getCalendar(view, { view: "day", date: "2031-06-10", status: "CANCELLED" });
    expect(cancelled.columns[0].items.map((i) => i.status)).toEqual(["CANCELLED"]);
  });

  it("week view shows seven days of one court, defaulting to the first", async () => {
    const { a, b, book, view } = await setup();
    await book(b.id, "2031-06-11T09:00");
    const cal = await getCalendar(view, { view: "week", date: "2031-06-10" });
    expect(cal.court?.id).toBe(a.id);
    expect(cal.columns.map((c) => c.date)).toEqual(["2031-06-09", "2031-06-10", "2031-06-11", "2031-06-12", "2031-06-13", "2031-06-14", "2031-06-15"]);
    const beta = await getCalendar(view, { view: "week", date: "2031-06-10", courtId: b.id });
    expect(beta.columns[2].items).toHaveLength(1);
    const sunday = await getCalendar(view, { view: "week", date: "2031-06-15" });
    expect(sunday.first).toBe("2031-06-09");
  });

  it("opens on the week of the court created first when no view or court is given", async () => {
    const { a, b, view } = await setup();
    const cal = await getCalendar(view, { date: "2031-06-10" });
    expect(cal.view).toBe("week");
    expect(cal.court?.id).toBe(a.id);
    await prisma.court.update({ where: { id: b.id }, data: { createdAt: new Date("2020-01-01") } });
    expect((await getCalendar(view, { date: "2031-06-10" })).court?.id).toBe(b.id);
    expect(cal.columns).toHaveLength(7);
  });

  it("month view aggregates per day in one pass", async () => {
    const { a, book, view } = await setup();
    await book(a.id, "2031-06-10T09:00");
    await book(a.id, "2031-06-10T10:00");
    const cal = await getCalendar(view, { view: "month", date: "2031-06-20" });
    expect(cal.days).toHaveLength(30);
    const day = cal.days.find((d) => d.date === "2031-06-10")!;
    expect(day.stats).toMatchObject({ bookings: 2, bookedMinutes: 120, availableMinutes: 2 * 840 });
    expect(cal.days.find((d) => d.date === "2031-06-11")!.stats.bookings).toBe(0);
  });

  it("does not leak other tenants and validates input", async () => {
    const mine = await setup();
    const other = await setup();
    await other.book(other.a.id, "2031-06-10T09:00");
    const cal = await getCalendar(mine.view, { view: "day", date: "2031-06-10" });
    expect(cal.columns.flatMap((c) => c.items)).toHaveLength(0);
    await expect(getCalendar(mine.view, { courtId: other.a.id })).rejects.toMatchObject({ status: 404 });
    await expect(getCalendar(mine.view, { date: "nope" })).rejects.toMatchObject({ status: 422 });
    await expect(getCalendar(mine.view, { view: "year" })).rejects.toMatchObject({ status: 422 });
  });
});

describe("getCalendar boundaries", () => {
  it("takes opening hours from the weekday of each column and keeps the court in month view", async () => {
    const { s, a, view } = await setup();
    const monday = "2031-06-09";
    const week = Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, isAvailable: true, openingMinute: 600, closingMinute: 1200, ...(dayOfWeek === weekdayOf(monday) ? { openingMinute: 480, closingMinute: 720 } : {}) }));
    await setCourtSchedule(s.write("courts.update"), a.id, week);
    const cal = await getCalendar(view, { view: "week", date: monday, courtId: a.id });
    const byDate = Object.fromEntries(cal.columns.map((c) => [c.date, [c.openingMinute, c.closingMinute]]));
    expect(byDate[monday]).toEqual([480, 720]);
    expect(byDate["2031-06-10"]).toEqual([600, 1200]);
    expect((await getCalendar(view, { view: "month", date: monday, courtId: a.id })).court?.id).toBe(a.id);
    expect((await getCalendar(view, { view: "month", date: monday })).court).toBeNull();
  });

  it("places a booking only on the days it overlaps, never on the day it starts or ends at midnight", async () => {
    const { s, a, view } = await setup();
    const customer = await createCustomer(s.tenant.id);
    await prisma.booking.create({ data: bookingData({ tenantId: s.tenant.id, courtId: a.id, customerId: customer.id }, at("2031-06-10T23:00"), at("2031-06-11T00:00")) });
    await prisma.booking.create({ data: bookingData({ tenantId: s.tenant.id, courtId: a.id, customerId: customer.id }, at("2031-06-11T00:00"), at("2031-06-11T01:00")) });
    const cal = await getCalendar(view, { view: "week", date: "2031-06-09", courtId: a.id });
    const counts = Object.fromEntries(cal.columns.map((c) => [c.date, c.items.map((i) => [i.startMin, i.endMin])]));
    expect(counts["2031-06-10"]).toEqual([[1380, 1440]]);
    expect(counts["2031-06-11"]).toEqual([[0, 60]]);
  });
});
