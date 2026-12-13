import { z } from "zod";
import type { TenantContext } from "@/modules/auth/session";
import { notFound } from "@/shared/errors/app-error";
import { parse } from "@/shared/http/validate";
import { addDays, isLocalDate, localDateOf, localMinuteToUtc, weekdayOf } from "@/shared/utils/time";
import { dayStats, type CalendarColumn, type CalendarItem } from "./grid";

const querySchema = z.object({
  view: z.enum(["day", "week", "month"]).default("day"),
  date: z.string().refine(isLocalDate, "Invalid date").optional(),
  courtId: z.string().uuid().optional(),
  status: z.enum(["CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"]).optional(),
});

export type CalendarQuery = z.infer<typeof querySchema>;

const startOfWeek = (date: string) => addDays(date, -weekdayOf(date));
const startOfMonth = (date: string) => `${date.slice(0, 7)}-01`;
function endOfMonth(date: string) {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

type View = CalendarQuery["view"];
type Interval = { startAt: Date; endAt: Date };
type CourtWithSchedules = { id: string; schedules: { dayOfWeek: number; isAvailable: boolean; openingMinute: number; closingMinute: number }[] };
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

function buildColumn(court: CourtWithSchedules, date: string, label: string, tz: string, bookings: BookingRow[], blocks: BlockRow[]): CalendarColumn {
  const dayStart = localMinuteToUtc(date, 0, tz).getTime();
  const dayEnd = localMinuteToUtc(addDays(date, 1), 0, tz).getTime();
  const items: CalendarItem[] = [];
  for (const b of bookings) {
    const k = b.courtId === court.id ? clipTo(dayStart, dayEnd, b) : null;
    if (k) items.push({ id: b.id, kind: "booking", ...k, label: b.customer.name, status: b.status });
  }
  for (const b of blocks) {
    const k = b.courtId === court.id ? clipTo(dayStart, dayEnd, b) : null;
    if (k) items.push({ id: b.id, kind: "block", ...k, label: b.reason });
  }
  const schedule = court.schedules.find((x) => x.dayOfWeek === weekdayOf(date));
  const open = schedule?.isAvailable ? schedule : null;
  return { key: `${court.id}:${date}`, label, date, courtId: court.id, openingMinute: open?.openingMinute ?? null, closingMinute: open?.closingMinute ?? null, items };
}

export async function getCalendar(ctx: TenantContext, input: unknown, now = new Date()) {
  const q = parse(querySchema, input);
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const date = q.date ?? localDateOf(now, tz);

  const courts = await ctx.db.court.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { name: "asc" }, include: { schedules: true } });
  const court = q.courtId ? courts.find((c) => c.id === q.courtId) : undefined;
  if (q.courtId && !court) throw notFound("Court not found");

  const { first, last } = rangeOf(q.view, date);
  const from = localMinuteToUtc(first, 0, tz);
  const to = localMinuteToUtc(addDays(last, 1), 0, tz);
  const scope = court ? [court] : courts;
  const courtIds = scope.map((c) => c.id);

  const [bookings, blocks] = await Promise.all([
    ctx.db.booking.findMany({
      where: { courtId: { in: courtIds }, startAt: { lt: to }, endAt: { gt: from }, status: q.status ?? { not: "CANCELLED" } },
      select: { id: true, courtId: true, startAt: true, endAt: true, status: true, customer: { select: { name: true } } },
    }),
    ctx.db.courtBlock.findMany({
      where: { courtId: { in: courtIds }, startAt: { lt: to }, endAt: { gt: from } },
      select: { id: true, courtId: true, startAt: true, endAt: true, reason: true },
    }),
  ]);

  const column = (c: CourtWithSchedules, d: string, label: string) => buildColumn(c, d, label, tz, bookings, blocks);
  const base = { view: q.view, date, first, last, courts };
  const noDays: { date: string; stats: DayStats }[] = [];

  if (q.view === "day") return { ...base, court: null, columns: scope.map((c) => column(c, date, c.name)), days: noDays };
  if (q.view === "week") {
    const target = court ?? courts[0];
    const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
    return { ...base, court: target ?? null, columns: target ? days.map((d) => column(target, d, d)) : [], days: noDays };
  }
  const monthDays = Array.from({ length: Number(last.slice(8)) }, (_, i) => addDays(first, i));
  return {
    ...base,
    court: court ?? null,
    columns: [] as CalendarColumn[],
    days: monthDays.map((d) => ({ date: d, stats: dayStats(scope.map((c) => column(c, d, c.name))) })),
  };
}
