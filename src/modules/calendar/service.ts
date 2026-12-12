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

export async function getCalendar(ctx: TenantContext, input: unknown, now = new Date()) {
  const q = parse(querySchema, input);
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const date = q.date ?? localDateOf(now, tz);

  const courts = await ctx.db.court.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { name: "asc" }, include: { schedules: true } });
  const court = q.courtId ? courts.find((c) => c.id === q.courtId) : undefined;
  if (q.courtId && !court) throw notFound("Court not found");

  const first = q.view === "day" ? date : q.view === "week" ? startOfWeek(date) : startOfMonth(date);
  const last = q.view === "day" ? date : q.view === "week" ? addDays(first, 6) : endOfMonth(date);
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

  const column = (c: (typeof courts)[number], d: string, label: string): CalendarColumn => {
    const dayStart = localMinuteToUtc(d, 0, tz).getTime();
    const dayEnd = localMinuteToUtc(addDays(d, 1), 0, tz).getTime();
    const clip = (start: Date, end: Date) => ({
      hit: start.getTime() < dayEnd && end.getTime() > dayStart,
      startMin: Math.max(0, Math.round((start.getTime() - dayStart) / 60_000)),
      endMin: Math.min(1440, Math.round((end.getTime() - dayStart) / 60_000)),
    });
    const items: CalendarItem[] = [
      ...bookings.filter((b) => b.courtId === c.id).flatMap((b) => {
        const k = clip(b.startAt, b.endAt);
        return k.hit ? [{ id: b.id, kind: "booking" as const, startMin: k.startMin, endMin: k.endMin, label: b.customer.name, status: b.status }] : [];
      }),
      ...blocks.filter((b) => b.courtId === c.id).flatMap((b) => {
        const k = clip(b.startAt, b.endAt);
        return k.hit ? [{ id: b.id, kind: "block" as const, startMin: k.startMin, endMin: k.endMin, label: b.reason }] : [];
      }),
    ];
    const sched = c.schedules.find((s) => s.dayOfWeek === weekdayOf(d));
    const open = sched?.isAvailable ? sched : null;
    return { key: `${c.id}:${d}`, label, date: d, courtId: c.id, openingMinute: open?.openingMinute ?? null, closingMinute: open?.closingMinute ?? null, items };
  };

  const days = Array.from({ length: q.view === "week" ? 7 : q.view === "day" ? 1 : Number(last.slice(8)) }, (_, i) => addDays(first, i));

  if (q.view === "day") {
    return { view: q.view, date, first, last, courts, court: null, columns: scope.map((c) => column(c, date, c.name)), days: [] as { date: string; stats: ReturnType<typeof dayStats> }[] };
  }
  if (q.view === "week") {
    const target = court ?? courts[0];
    return { view: q.view, date, first, last, courts, court: target ?? null, columns: target ? days.map((d) => column(target, d, d)) : [], days: [] as { date: string; stats: ReturnType<typeof dayStats> }[] };
  }
  return {
    view: q.view,
    date,
    first,
    last,
    courts,
    court: court ?? null,
    columns: [] as CalendarColumn[],
    days: days.map((d) => ({ date: d, stats: dayStats(scope.map((c) => column(c, d, c.name)))})),
  };
}
