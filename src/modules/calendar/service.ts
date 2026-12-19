import { z } from "zod";
import type { TenantContext } from "@/modules/auth/session";
import { notFound } from "@/shared/errors/app-error";
import { parse } from "@/shared/http/validate";
import { addDays, isLocalDate, localDateOf, localMinuteToUtc, weekdayOf } from "@/shared/utils/time";
import { dayStats, type CalendarColumn, type CalendarItem } from "./grid";

const querySchema = z.object({
  view: z.enum(["day", "week", "month"]).default("week"),
  date: z.string().refine(isLocalDate, "Invalid date").optional(),
  courtId: z.string().uuid().optional(),
  status: z.enum(["CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"]).optional(),
});

export type CalendarQuery = z.infer<typeof querySchema>;

const startOfWeek = (date: string) => addDays(date, -((weekdayOf(date) + 6) % 7));
const startOfMonth = (date: string) => `${date.slice(0, 7)}-01`;
function endOfMonth(date: string) {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

type View = CalendarQuery["view"];
type Interval = { startAt: Date; endAt: Date };
type CourtWithSchedules = { id: string; name: string; schedules: { dayOfWeek: number; isAvailable: boolean; openingMinute: number; closingMinute: number }[] };
type DayStats = ReturnType<typeof dayStats>;

function rangeOf(view: View, date: string) {
  if (view === "day") return { first: date, last: date };
  if (view === "week") {
    const first = startOfWeek(date);
    return { first, last: addDays(first, 6) };
  }
  return { first: startOfMonth(date), last: endOfMonth(date) };
}

function clipTo(dayStart: number, dayEnd: number, { startAt, endAt }: Interval) {
  if (startAt.getTime() >= dayEnd || endAt.getTime() <= dayStart) return null;
  return {
    startMin: Math.max(0, Math.round((startAt.getTime() - dayStart) / 60_000)),
    endMin: Math.min(1440, Math.round((endAt.getTime() - dayStart) / 60_000)),
  };
}

type BookingRow = Interval & { id: string; courtId: string; status: string; customer: { name: string } };
type BlockRow = Interval & { id: string; courtId: string; reason: string };

function itemsFor(court: CourtWithSchedules, dayStart: number, dayEnd: number, bookings: BookingRow[], blocks: BlockRow[]): CalendarItem[] {
  const items: CalendarItem[] = [];
  for (const b of bookings.filter((x) => x.courtId === court.id)) {
    const k = clipTo(dayStart, dayEnd, b);
    if (k) items.push({ id: b.id, kind: "booking", ...k, label: b.customer.name, status: b.status });
  }
  for (const b of blocks.filter((x) => x.courtId === court.id)) {
    const k = clipTo(dayStart, dayEnd, b);
    if (k) items.push({ id: b.id, kind: "block", ...k, label: b.reason });
  }
  return items;
}

function openingOf(court: CourtWithSchedules, date: string) {
  const schedule = court.schedules.find((x) => x.dayOfWeek === weekdayOf(date));
  return schedule?.isAvailable ? { openingMinute: schedule.openingMinute, closingMinute: schedule.closingMinute } : { openingMinute: null, closingMinute: null };
}

function buildColumn(court: CourtWithSchedules, date: string, label: string, tz: string, bookings: BookingRow[], blocks: BlockRow[]): CalendarColumn {
  const dayStart = localMinuteToUtc(date, 0, tz).getTime();
  const dayEnd = localMinuteToUtc(addDays(date, 1), 0, tz).getTime();
  return { key: `${court.id}:${date}`, label, date, courtId: court.id, ...openingOf(court, date), items: itemsFor(court, dayStart, dayEnd, bookings, blocks) };
}

async function loadRange(ctx: TenantContext, courtIds: string[], from: Date, to: Date, status: CalendarQuery["status"]) {
  return Promise.all([
    ctx.db.booking.findMany({
      where: { courtId: { in: courtIds }, startAt: { lt: to }, endAt: { gt: from }, status: status ?? { not: "CANCELLED" } },
      select: { id: true, courtId: true, startAt: true, endAt: true, status: true, customer: { select: { name: true } } },
    }),
    ctx.db.courtBlock.findMany({
      where: { courtId: { in: courtIds }, startAt: { lt: to }, endAt: { gt: from } },
      select: { id: true, courtId: true, startAt: true, endAt: true, reason: true },
    }),
  ]);
}

const oldest = <T extends { createdAt: Date }>(courts: T[]) => [...courts].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())[0];

const daysFrom = (first: string, count: number) => Array.from({ length: count }, (_, i) => addDays(first, i));

async function loadCourts(ctx: TenantContext, courtId: string | undefined) {
  const courts = await ctx.db.court.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { name: "asc" }, include: { schedules: true } });
  const court = courtId ? courts.find((c) => c.id === courtId) : undefined;
  if (courtId && !court) throw notFound("Court not found");
  return { courts, court };
}

export async function getCalendar(ctx: TenantContext, input: unknown, now = new Date()) {
  const q = parse(querySchema, input);
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const date = q.date ?? localDateOf(now, tz);

  const { courts, court } = await loadCourts(ctx, q.courtId);

  const { first, last } = rangeOf(q.view, date);
  const scope = court ? [court] : courts;
  const [bookings, blocks] = await loadRange(ctx, scope.map((c) => c.id), localMinuteToUtc(first, 0, tz), localMinuteToUtc(addDays(last, 1), 0, tz), q.status);

  const column = (c: CourtWithSchedules, d: string, label: string) => buildColumn(c, d, label, tz, bookings, blocks);
  const base = { view: q.view, date, first, last, courts };
  const noDays: { date: string; stats: DayStats }[] = [];

  if (q.view === "day") return { ...base, court: null, columns: scope.map((c) => column(c, date, c.name)), days: noDays };
  if (q.view === "week") return weekView(base, court ?? oldest(courts), first, column, noDays);
  return monthView(base, court, scope, first, last, column);
}

type Column = (c: CourtWithSchedules, d: string, label: string) => CalendarColumn;
type Base = { view: View; date: string; first: string; last: string; courts: CourtWithSchedules[] };

function weekView(base: Base, target: CourtWithSchedules | undefined, first: string, column: Column, noDays: { date: string; stats: DayStats }[]) {
  const columns = target ? daysFrom(first, 7).map((d) => column(target, d, d)) : [];
  return { ...base, court: target ?? null, columns, days: noDays };
}

function monthView(base: Base, court: CourtWithSchedules | undefined, scope: CourtWithSchedules[], first: string, last: string, column: Column) {
  return {
    ...base,
    court: court ?? null,
    columns: [] as CalendarColumn[],
    days: daysFrom(first, Number(last.slice(8))).map((d) => ({ date: d, stats: dayStats(scope.map((c) => column(c, d, c.name))) })),
  };
}
