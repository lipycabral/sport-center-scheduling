import type { TenantContext } from "@/modules/auth/session";
import { notFound } from "@/shared/errors/app-error";
import { parse } from "@/shared/http/validate";
import { addDays, localDateOf, localMinuteToUtc } from "@/shared/utils/time";
import { periodQuerySchema, resolvePeriod, type Period } from "./period";

export type Status = "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

export type DatasetBooking = {
  id: string;
  courtId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  startAt: Date;
  endAt: Date;
  status: Status;
  totalAmount: number;
  cancelledLate: boolean;
  cancellationReason: string | null;
  source: "PUBLIC" | "ADMIN";
};

export type Dataset = {
  tz: string;
  now: Date;
  period: Period;
  courts: { id: string; name: string; schedules: { dayOfWeek: number; isAvailable: boolean; openingMinute: number; closingMinute: number }[] }[];
  bookings: DatasetBooking[];
  blocks: { courtId: string; startAt: Date; endAt: Date }[];
  counts: { previous: number; today: number; yesterday: number; future: number; customersTotal: number; customersNew: number };
};

export async function loadDataset(ctx: TenantContext, input: unknown, now = new Date()): Promise<Dataset> {
  const query = parse(periodQuerySchema, input);
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const period = resolvePeriod(query, tz, now);

  const allCourts = await ctx.db.court.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" }, include: { schedules: true } });
  const courts = query.courtId ? allCourts.filter((c) => c.id === query.courtId) : allCourts;
  if (query.courtId && courts.length === 0) throw notFound("Court not found");
  const courtFilter = query.courtId ? { courtId: query.courtId } : {};

  const today = localDateOf(now, tz);
  const todayStart = localMinuteToUtc(today, 0, tz);
  const tomorrowStart = localMinuteToUtc(addDays(today, 1), 0, tz);
  const yesterdayStart = localMinuteToUtc(addDays(today, -1), 0, tz);
  const alive = { status: { not: "CANCELLED" as const }, ...courtFilter };
  const inRange = (a: Date, b: Date) => ({ startAt: { gte: a, lt: b } });

  const [bookings, blocks, previous, todayCount, yesterday, future, customersTotal, customersNew] = await Promise.all([
    ctx.db.booking.findMany({
      where: { ...courtFilter, ...inRange(period.fromUtc, period.toUtc) },
      select: {
        id: true, courtId: true, customerId: true, startAt: true, endAt: true, status: true, totalAmount: true, cancelledLate: true, cancellationReason: true, source: true,
        customer: { select: { name: true, phone: true } },
      },
      orderBy: { startAt: "asc" },
    }),
    ctx.db.courtBlock.findMany({
      where: { ...courtFilter, startAt: { lt: period.toUtc }, endAt: { gt: period.fromUtc } },
      select: { courtId: true, startAt: true, endAt: true },
    }),
    ctx.db.booking.count({ where: { ...alive, ...inRange(period.previous.fromUtc, period.previous.toUtc) } }),
    ctx.db.booking.count({ where: { ...alive, ...inRange(todayStart, tomorrowStart) } }),
    ctx.db.booking.count({ where: { ...alive, ...inRange(yesterdayStart, todayStart) } }),
    ctx.db.booking.count({ where: { ...courtFilter, status: "CONFIRMED", startAt: { gt: now } } }),
    ctx.db.customer.count({ where: { anonymizedAt: null } }),
    ctx.db.customer.count({ where: { anonymizedAt: null, createdAt: { gte: period.fromUtc, lt: period.toUtc } } }),
  ]);

  return {
    tz,
    now,
    period,
    courts: courts.map((c) => ({ id: c.id, name: c.name, schedules: c.schedules })),
    bookings: bookings.map(({ customer, totalAmount, ...b }) => ({ ...b, totalAmount: Number(totalAmount), customerName: customer.name, customerPhone: customer.phone })),
    blocks,
    counts: { previous, today: todayCount, yesterday, future, customersTotal, customersNew },
  };
}
