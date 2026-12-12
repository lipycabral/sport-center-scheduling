import { describe, expect, it } from "vitest";
import { checkWindow, computeSlots, type EngineInput } from "@/modules/availability/engine";
import { localToUtc } from "@/shared/utils/time";

const TZ = "America/Manaus";
const at = (local: string, tz = TZ) => localToUtc(local, tz)!;
const week = (over: Partial<EngineInput["schedules"][number]> = {}, perDay: Record<number, Partial<EngineInput["schedules"][number]>> = {}) =>
  Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, isAvailable: true, openingMinute: 480, closingMinute: 720, ...over, ...perDay[dayOfWeek] }));

const base = (over: Partial<EngineInput> = {}): EngineInput => ({
  timezone: TZ,
  now: at("2030-01-01T00:00"),
  rules: "public",
  court: { status: "ACTIVE", defaultDurationMinutes: 60, bufferMinutes: 0, minAdvanceMinutes: null, maxAdvanceDays: null },
  defaults: { minAdvanceMinutes: 60, maxAdvanceDays: 30 },
  schedules: week(),
  bookings: [],
  blocks: [],
  ...over,
});

const DATE = "2030-01-10";
const view = (i: EngineInput) => computeSlots(i, DATE).map((s) => `${s.startAt.toISOString().slice(11, 16)}:${s.status}`);

describe("computeSlots", () => {
  it("builds a fixed grid from the default duration inside opening hours (local time to UTC)", () => {
    expect(view(base())).toEqual(["12:00:AVAILABLE", "13:00:AVAILABLE", "14:00:AVAILABLE", "15:00:AVAILABLE"]);
    const ninety = base({ court: { ...base().court, defaultDurationMinutes: 90 } });
    expect(computeSlots(ninety, DATE)).toHaveLength(2);
  });

  it("returns nothing for closed days or inactive courts", () => {
    const thursday = new Date(`${DATE}T00:00:00Z`).getUTCDay();
    expect(computeSlots(base({ schedules: week({}, { [thursday]: { isAvailable: false } }) }), DATE)).toEqual([]);
    expect(computeSlots(base({ court: { ...base().court, status: "INACTIVE" } }), DATE)).toEqual([]);
  });

  it("marks booked, blocked and cancelled-free slots", () => {
    const booking = { startAt: at(`${DATE}T09:00`), endAt: at(`${DATE}T10:00`), bufferMinutes: 0 };
    const block = { startAt: at(`${DATE}T10:30`), endAt: at(`${DATE}T11:30`) };
    expect(view(base({ bookings: [booking], blocks: [block] }))).toEqual(["12:00:AVAILABLE", "13:00:BOOKED", "14:00:BLOCKED", "15:00:BLOCKED"]);
  });

  it("counts the buffer on both sides of existing bookings", () => {
    const booking = { startAt: at(`${DATE}T09:00`), endAt: at(`${DATE}T10:00`), bufferMinutes: 15 };
    expect(view(base({ bookings: [booking] }))).toEqual(["12:00:AVAILABLE", "13:00:BOOKED", "14:00:BOOKED", "15:00:AVAILABLE"]);
    const withCourtBuffer = base({ court: { ...base().court, bufferMinutes: 15 }, bookings: [{ ...booking, bufferMinutes: 0 }] });
    expect(view(withCourtBuffer)).toEqual(["12:00:BOOKED", "13:00:BOOKED", "14:00:AVAILABLE", "15:00:AVAILABLE"]);
  });

  it("applies public advance rules but lets the admin ignore them", () => {
    const now = at(`${DATE}T08:30`);
    expect(view(base({ now }))).toEqual(["12:00:PAST", "13:00:TOO_SOON", "14:00:AVAILABLE", "15:00:AVAILABLE"]);
    expect(view(base({ now, rules: "admin" }))).toEqual(["12:00:PAST", "13:00:AVAILABLE", "14:00:AVAILABLE", "15:00:AVAILABLE"]);
    expect(view(base({ now, rules: "admin", allowPast: true }))[0]).toBe("12:00:AVAILABLE");
  });

  it("uses court overrides over the establishment defaults and flags too far dates", () => {
    const now = at("2030-01-01T00:00");
    const farCourt = { ...base().court, maxAdvanceDays: 5 };
    expect(view(base({ now, court: farCourt })).every((s) => s.endsWith("TOO_FAR"))).toBe(true);
    const soon = { ...base().court, minAdvanceMinutes: 0 };
    const lateNow = at(`${DATE}T08:00`);
    expect(view(base({ now: lateNow, court: soon }))[0]).toBe("12:00:AVAILABLE");
  });

  it("supports closing at midnight and stays correct across a daylight saving change", () => {
    const midnight = base({ schedules: week({ openingMinute: 1320, closingMinute: 1440 }) });
    expect(view(midnight)).toEqual(["02:00:AVAILABLE", "03:00:AVAILABLE"]);
    const ny = base({ timezone: "America/New_York", schedules: week({ openingMinute: 480, closingMinute: 600 }) });
    const march = computeSlots({ ...ny, now: at("2030-03-01T00:00", "America/New_York") }, "2030-03-10").map((s) => s.startAt.toISOString().slice(11, 16));
    const before = computeSlots({ ...ny, now: at("2030-03-01T00:00", "America/New_York") }, "2030-03-09").map((s) => s.startAt.toISOString().slice(11, 16));
    expect(before).toEqual(["13:00", "14:00"]);
    expect(march).toEqual(["12:00", "13:00"]);
  });
});

describe("checkWindow", () => {
  const i = base({ rules: "admin" });
  it("accepts a booking inside opening hours and rejects the rest", () => {
    expect(checkWindow(i, at(`${DATE}T09:00`), at(`${DATE}T10:00`))).toBeNull();
    expect(checkWindow(i, at(`${DATE}T07:30`), at(`${DATE}T08:30`))).toBe("OUTSIDE_HOURS");
    expect(checkWindow(i, at(`${DATE}T11:30`), at(`${DATE}T12:30`))).toBe("OUTSIDE_HOURS");
    expect(checkWindow(base({ rules: "admin", schedules: week({ isAvailable: false }) }), at(`${DATE}T09:00`), at(`${DATE}T10:00`))).toBe("CLOSED");
    expect(checkWindow(base({ court: { ...i.court, status: "INACTIVE" } }), at(`${DATE}T09:00`), at(`${DATE}T10:00`))).toBe("COURT_INACTIVE");
  });

  it("flags past starts unless allowed and enforces public advance rules", () => {
    const now = at(`${DATE}T09:30`);
    expect(checkWindow(base({ rules: "admin", now }), at(`${DATE}T09:00`), at(`${DATE}T10:00`))).toBe("PAST");
    expect(checkWindow(base({ rules: "admin", now, allowPast: true }), at(`${DATE}T09:00`), at(`${DATE}T10:00`))).toBeNull();
    expect(checkWindow(base({ rules: "public", now }), at(`${DATE}T10:00`), at(`${DATE}T11:00`))).toBe("TOO_SOON");
  });
});
