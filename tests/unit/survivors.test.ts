import { describe, expect, it } from "vitest";
import { buildReport, toCsv } from "@/modules/analytics/reports";
import { availableMinutes, bookingsPerHour, courtPerformance, overview, recurringCustomers } from "@/modules/analytics/metrics";
import { resolvePeriod } from "@/modules/analytics/period";
import type { Dataset, DatasetBooking } from "@/modules/analytics/dataset";
import { checkWindow, computeSlots, type EngineInput } from "@/modules/availability/engine";
import { buildGrid, type CalendarColumn } from "@/modules/calendar/grid";
import { normalizeBrazilianMobile } from "@/shared/utils/phone";
import { isLocalDate, localToUtc, timeToMinutes } from "@/shared/utils/time";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const NOW = at("2031-03-15T12:00");

const day = (dayOfWeek: number, over = {}) => ({ dayOfWeek, isAvailable: true, openingMinute: 480, closingMinute: 600, ...over });
const booking = (over: Partial<DatasetBooking> = {}): DatasetBooking => ({
  id: "b", courtId: "c1", customerId: "u1", customerName: "Ana", customerPhone: "+5568999990001",
  startAt: at("2031-03-17T09:00"), endAt: at("2031-03-17T10:00"), status: "CONFIRMED", totalAmount: 100,
  cancelledLate: false, cancellationReason: null, source: "ADMIN", ...over,
});
const dataset = (over: Partial<Dataset> = {}): Dataset => ({
  tz: TZ,
  now: NOW,
  period: resolvePeriod({ range: "custom", from: "2031-03-17", to: "2031-03-18" }, TZ, NOW),
  courts: [
    { id: "c1", name: "Court 1", schedules: [day(1), day(2)] },
    { id: "c2", name: "Court 2", schedules: [day(2, { openingMinute: 0, closingMinute: 60 })] },
  ],
  bookings: [],
  blocks: [],
  counts: { previous: 0, today: 0, yesterday: 0, future: 0, customersTotal: 0, customersNew: 0 },
  ...over,
});

describe("phone and time parsing", () => {
  it("only strips the country code when it leads a long number", () => {
    expect(normalizeBrazilianMobile("+55 68 99999-0001")).toBe("+5568999990001");
    expect(normalizeBrazilianMobile("(55) 99999-1234")).toBe("+5555999991234");
    expect(normalizeBrazilianMobile("5111999991234")).toBeNull();
  });

  it("rejects local timestamps with extra characters on either side", () => {
    expect(localToUtc("2031-03-15T10:00", TZ)).not.toBeNull();
    expect(localToUtc("x2031-03-15T10:00", TZ)).toBeNull();
    expect(localToUtc("2031-03-15T10:00x", TZ)).toBeNull();
  });

  it("validates time of day strictly", () => {
    expect(timeToMinutes("24:00")).toBe(1440);
    expect(timeToMinutes("10:59")).toBe(659);
    expect(timeToMinutes("10:60")).toBeNull();
    expect(timeToMinutes("10:75")).toBeNull();
    expect(timeToMinutes("x10:00")).toBeNull();
    expect(timeToMinutes("10:00x")).toBeNull();
    expect(timeToMinutes("24:01")).toBeNull();
  });

  it("validates local dates", () => {
    expect(isLocalDate("2031-03-15")).toBe(true);
    expect(isLocalDate("2031-3-15")).toBe(false);
    expect(isLocalDate("nope")).toBe(false);
  });
});

describe("period errors", () => {
  const fail = (q: Parameters<typeof resolvePeriod>[0]) => {
    try {
      resolvePeriod(q, TZ, NOW);
    } catch (e) {
      return (e as { details: { message: string }[] }).details.map((d) => d.message);
    }
    return [];
  };

  it("explains an invalid or too long custom period", () => {
    expect(fail({ range: "custom" })).toEqual(["Invalid custom period"]);
    expect(fail({ range: "custom", from: "2030-01-01", to: "2031-12-31" })[0]).toMatch(/limited to/);
  });
});

describe("metrics", () => {
  it("measures availability per court and weekday", () => {
    const d = dataset();
    expect(availableMinutes(d, "c1")).toBe(240);
    expect(availableMinutes(d, "c2")).toBe(60);
    expect(availableMinutes(d, "missing")).toBe(0);
  });

  it("caps occupancy at 100 and reports 0 without availability", () => {
    const over = dataset({ bookings: [booking({ startAt: at("2031-03-17T08:00"), endAt: at("2031-03-17T12:00") })] });
    expect(courtPerformance(over)[0].occupancy).toBe(100);
    const closed = dataset({ courts: [{ id: "c1", name: "Court 1", schedules: [] }], bookings: [booking()] });
    expect(courtPerformance(closed)[0].occupancy).toBe(0);
    const o = overview(closed, true);
    expect(o.kpis.occupancy.percent).toBe(0);
    expect(o.kpis.cancellations.percent).toBe(0);
    expect(overview(dataset(), false).kpis.cancellations.percent).toBe(0);
  });

  it("forecasts only confirmed bookings that start after now", () => {
    const future = at("2031-03-17T09:00");
    const d = dataset({
      bookings: [
        booking({ id: "1", startAt: future, endAt: at("2031-03-17T10:00"), totalAmount: 50 }),
        booking({ id: "2", startAt: at("2031-03-14T09:00"), endAt: at("2031-03-14T10:00"), totalAmount: 20 }),
        booking({ id: "3", status: "COMPLETED", totalAmount: 30 }),
        booking({ id: "4", status: "CANCELLED", totalAmount: 70 }),
        booking({ id: "5", startAt: NOW, endAt: at("2031-03-15T13:00"), totalAmount: 5 }),
      ],
    });
    expect(courtPerformance(d)[0]).toMatchObject({ forecast: 50, realized: 30 });
    expect(overview(d, true).kpis.revenue).toEqual({ realized: 30, forecast: 50 });
    expect(overview(d, false).kpis).not.toHaveProperty("revenue");
  });

  it("orders hours ascending", () => {
    const d = dataset({ bookings: [booking({ id: "1", startAt: at("2031-03-17T15:00") }), booking({ id: "2", startAt: at("2031-03-17T09:00") }), booking({ id: "3", startAt: at("2031-03-17T11:00") })] });
    expect(bookingsPerHour(d).map((h) => h.hour)).toEqual([9, 11, 15]);
  });

  it("counts recurring customers from live bookings only, most bookings first then by name", () => {
    const d = dataset({
      bookings: [
        booking({ id: "1", customerId: "a", customerName: "Zed" }),
        booking({ id: "2", customerId: "a", customerName: "Zed" }),
        booking({ id: "3", customerId: "b", customerName: "Bia" }),
        booking({ id: "4", customerId: "b", customerName: "Bia" }),
        booking({ id: "5", customerId: "c", customerName: "Cid" }),
        booking({ id: "6", customerId: "c", customerName: "Cid" }),
        booking({ id: "7", customerId: "c", customerName: "Cid" }),
        booking({ id: "8", customerId: "d", customerName: "Dan" }),
        booking({ id: "9", customerId: "d", customerName: "Dan", status: "CANCELLED" }),
      ],
    });
    expect(recurringCustomers(d).map((c) => c.name)).toEqual(["Cid", "Bia", "Zed"]);
  });
});

describe("reports", () => {
  const hours = (list: number[]) => list.map((h, i) => booking({ id: String(i), startAt: at(`2031-03-17T${String(h).padStart(2, "0")}:00`), endAt: at(`2031-03-17T${String(h + 1).padStart(2, "0")}:00`) }));

  it("orders peak hours by count then hour", () => {
    const d = dataset({ bookings: [...hours([15, 15, 9, 11, 11])] });
    expect(buildReport(d, "peak-hours", true).rows.map((r) => r.hour)).toEqual(["11:00", "15:00", "09:00"]);
  });

  it("orders busiest days by count then date and ignores cancelled bookings", () => {
    const d = dataset({
      bookings: [
        booking({ id: "1", startAt: at("2031-03-18T09:00"), endAt: at("2031-03-18T10:00") }),
        booking({ id: "2", startAt: at("2031-03-17T09:00") }),
        booking({ id: "3", startAt: at("2031-03-17T10:00"), endAt: at("2031-03-17T11:00") }),
        booking({ id: "4", startAt: at("2031-03-19T09:00"), endAt: at("2031-03-19T10:00") }),
        booking({ id: "5", startAt: at("2031-03-19T10:00"), endAt: at("2031-03-19T11:00") }),
        booking({ id: "6", startAt: at("2031-03-19T11:00"), endAt: at("2031-03-19T12:00"), status: "CANCELLED" }),
      ],
    });
    expect(buildReport(d, "busiest-days", true).rows.map((r) => [r.date, r.count])).toEqual([["17/03/2031", 2], ["19/03/2031", 2], ["18/03/2031", 1]]);
  });

  it("builds the forecast per day in date order from future confirmed bookings only", () => {
    const d = dataset({
      bookings: [
        booking({ id: "1", startAt: at("2031-03-19T09:00"), endAt: at("2031-03-19T10:00"), totalAmount: 10 }),
        booking({ id: "2", startAt: at("2031-03-17T09:00"), totalAmount: 20 }),
        booking({ id: "3", startAt: at("2031-03-17T10:00"), endAt: at("2031-03-17T11:00"), totalAmount: 5 }),
        booking({ id: "4", startAt: at("2031-03-18T10:00"), endAt: at("2031-03-18T11:00"), status: "COMPLETED", totalAmount: 99 }),
        booking({ id: "5", startAt: at("2031-03-14T10:00"), endAt: at("2031-03-14T11:00"), totalAmount: 99 }),
        booking({ id: "6", startAt: NOW, endAt: at("2031-03-15T13:00"), totalAmount: 99 }),
      ],
    });
    expect(buildReport(d, "forecast-revenue", true).rows).toEqual([
      { date: "17/03/2031", count: 2, amount: 25 },
      { date: "19/03/2031", count: 1, amount: 10 },
    ]);
  });

  it("only guards a formula character at the start of a cell", () => {
    const csv = toCsv({ type: "bookings", title: "t", columns: [{ key: "a", label: "A" }], rows: [{ a: "a=b" }, { a: "\tx" }, { a: "\rx" }, { a: "-1" }, { a: "@x" }, { a: "x+y" }] });
    expect(csv).toContain("\r\na=b\r\n");
    expect(csv).toContain("'\tx");
    expect(csv).toContain("\"'\rx\"");
    expect(csv).toContain("'-1");
    expect(csv).toContain("'@x");
    expect(csv).toContain("\r\nx+y\r\n");
  });
});

describe("grid", () => {
  const col = (over: Partial<CalendarColumn> = {}): CalendarColumn => ({ key: "a", label: "A", date: "2031-01-01", courtId: "c", openingMinute: 480, closingMinute: 600, items: [], ...over });
  const item = (id: string, startMin: number, endMin: number) => ({ id, kind: "booking" as const, startMin, endMin, label: id, status: "CONFIRMED" });

  it("returns an empty grid when there is nothing to show", () => {
    expect(buildGrid([col({ openingMinute: null, closingMinute: null })])).toEqual({ rows: [], cells: [] });
  });

  it("shows the earliest item when several share a row", () => {
    const { cells } = buildGrid([col({ items: [item("late", 495, 510), item("early", 480, 495)] })]);
    expect(cells[0][0]).toMatchObject({ kind: "item", item: { id: "early" } });
  });

  it("spans items to the row where they end", () => {
    const { cells } = buildGrid([col({ openingMinute: 600, closingMinute: 720, items: [item("a", 600, 690)] })]);
    expect(cells[0][0]).toMatchObject({ rowSpan: 3 });
    expect(cells[3][0]).toMatchObject({ kind: "free" });
  });

  it("closes the last partial step of a column", () => {
    const { rows, cells } = buildGrid([col({ openingMinute: 570, closingMinute: 615 })]);
    expect(rows).toEqual([570, 600]);
    expect(cells.map((r) => r[0]?.kind)).toEqual(["free", "closed"]);
  });

  it("keeps free cells before a late item and closed cells after the closing time", () => {
    const { cells } = buildGrid([col({ openingMinute: 480, closingMinute: 540, items: [item("x", 600, 630)] })]);
    expect(cells.map((r) => r[0]?.kind)).toEqual(["free", "free", "closed", "closed", "item"]);
  });
});

describe("engine", () => {
  const base = (over: Partial<EngineInput> = {}): EngineInput => ({
    timezone: TZ,
    now: at("2030-01-01T00:00"),
    rules: "public",
    court: { status: "ACTIVE", defaultDurationMinutes: 60, bufferMinutes: 0, minAdvanceMinutes: null, maxAdvanceDays: null },
    defaults: { minAdvanceMinutes: 60, maxAdvanceDays: 10 },
    schedules: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, isAvailable: true, openingMinute: 0, closingMinute: 1440 })),
    bookings: [],
    blocks: [],
    ...over,
  });

  it("allows a start exactly at the booking horizon and refuses one past it", () => {
    const i = base();
    const edge = new Date(i.now.getTime() + 10 * 86_400_000);
    expect(checkWindow(i, edge, new Date(edge.getTime() + 3_600_000))).toBeNull();
    const past = new Date(edge.getTime() + 60_000);
    expect(checkWindow(i, past, new Date(past.getTime() + 3_600_000))).toBe("TOO_FAR");
  });

  it("converts buffers from minutes", () => {
    const date = "2030-01-05";
    const slots = (i: EngineInput) => computeSlots(i, date).map((s) => s.status);
    const b = { startAt: at(`${date}T09:00`), endAt: at(`${date}T10:00`), bufferMinutes: 30 };
    const withBooking = slots(base({ bookings: [b] }));
    expect(withBooking[10]).toBe("BOOKED");
    expect(withBooking[11]).toBe("AVAILABLE");
    const withCourtBuffer = slots(base({ court: { ...base().court, bufferMinutes: 30 }, bookings: [{ ...b, bufferMinutes: 0 }] }));
    expect(withCourtBuffer[8]).toBe("BOOKED");
    expect(withCourtBuffer[7]).toBe("AVAILABLE");
  });
});
