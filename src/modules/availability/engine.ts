import { addDays, localDateOf, localMinuteToUtc, weekdayOf } from "@/shared/utils/time";

export type SlotStatus = "AVAILABLE" | "BOOKED" | "BLOCKED" | "PAST" | "TOO_SOON" | "TOO_FAR";
export type Slot = { startAt: Date; endAt: Date; status: SlotStatus };

export type EngineInput = {
  timezone: string;
  now: Date;
  rules: "public" | "admin";
  allowPast?: boolean;
  court: {
    status: "ACTIVE" | "INACTIVE";
    defaultDurationMinutes: number;
    bufferMinutes: number;
    minAdvanceMinutes: number | null;
    maxAdvanceDays: number | null;
  };
  defaults: { minAdvanceMinutes: number; maxAdvanceDays: number };
  schedules: { dayOfWeek: number; isAvailable: boolean; openingMinute: number; closingMinute: number }[];
  bookings: { startAt: Date; endAt: Date; bufferMinutes: number }[];
  blocks: { startAt: Date; endAt: Date }[];
};

type TimingProblem = "PAST" | "TOO_SOON" | "TOO_FAR";
export type WindowProblem = "COURT_INACTIVE" | "CLOSED" | "OUTSIDE_HOURS" | TimingProblem;

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;
const MINUTE = 60_000;

export function openingWindow(date: string, i: Pick<EngineInput, "timezone" | "schedules">) {
  const day = i.schedules.find((s) => s.dayOfWeek === weekdayOf(date));
  if (!day || !day.isAvailable) return null;
  return {
    opensAt: localMinuteToUtc(date, day.openingMinute, i.timezone),
    closesAt: localMinuteToUtc(date, day.closingMinute, i.timezone),
    openingMinute: day.openingMinute,
    closingMinute: day.closingMinute,
  };
}

function timingProblem(i: EngineInput, start: Date): TimingProblem | null {
  const now = i.now.getTime();
  if (start.getTime() < now && !i.allowPast) return "PAST";
  if (i.rules === "public") {
    const minAdvance = i.court.minAdvanceMinutes ?? i.defaults.minAdvanceMinutes;
    const maxDays = i.court.maxAdvanceDays ?? i.defaults.maxAdvanceDays;
    if (start.getTime() < now + minAdvance * MINUTE) return "TOO_SOON";
    if (start.getTime() > now + maxDays * 86_400_000) return "TOO_FAR";
  }
  return null;
}

export function checkWindow(i: EngineInput, start: Date, end: Date): WindowProblem | null {
  if (i.court.status !== "ACTIVE") return "COURT_INACTIVE";
  const win = openingWindow(localDateOf(start, i.timezone), i);
  if (!win) return "CLOSED";
  if (start < win.opensAt || end > win.closesAt) return "OUTSIDE_HOURS";
  return timingProblem(i, start);
}

export function computeSlots(i: EngineInput, date: string): Slot[] {
  if (i.court.status !== "ACTIVE") return [];
  const win = openingWindow(date, i);
  if (!win) return [];

  const step = i.court.defaultDurationMinutes;
  const slots: Slot[] = [];
  for (let m = win.openingMinute; m + step <= win.closingMinute; m += step) {
    const startAt = localMinuteToUtc(date, m, i.timezone);
    const endAt = localMinuteToUtc(date, m + step, i.timezone);
    const occupiedEnd = endAt.getTime() + i.court.bufferMinutes * MINUTE;

    let status: SlotStatus = "AVAILABLE";
    if (i.bookings.some((b) => overlaps(startAt.getTime(), occupiedEnd, b.startAt.getTime(), b.endAt.getTime() + b.bufferMinutes * MINUTE))) {
      status = "BOOKED";
    } else if (i.blocks.some((b) => overlaps(startAt.getTime(), endAt.getTime(), b.startAt.getTime(), b.endAt.getTime()))) {
      status = "BLOCKED";
    } else {
      status = timingProblem(i, startAt) ?? "AVAILABLE";
    }
    slots.push({ startAt, endAt, status });
  }
  return slots;
}

export const dayBounds = (date: string, timezone: string) => ({
  from: localMinuteToUtc(date, 0, timezone),
  to: localMinuteToUtc(addDays(date, 1), 0, timezone),
});
