import type { TenantDb } from "@/infrastructure/database/tenant-db";
import { notFound } from "@/shared/errors/app-error";
import { isLocalDate } from "@/shared/utils/time";
import { badRequest } from "@/shared/errors/app-error";
import { computeSlots, dayBounds, type EngineInput } from "./engine";

export type AvailabilityDb = Pick<TenantDb, "court" | "tenantSettings" | "booking" | "courtBlock">;

export async function engineInputFor(
  db: AvailabilityDb,
  courtId: string,
  range: { from: Date; to: Date },
  opts: { timezone: string; rules: "public" | "admin"; allowPast?: boolean; now?: Date },
) {
  const court = await db.court.findFirst({ where: { id: courtId, deletedAt: null }, include: { schedules: true } });
  if (!court) throw notFound("Court not found");
  const settings = await db.tenantSettings.findFirstOrThrow();
  const padFrom = new Date(range.from.getTime() - 86_400_000);
  const padTo = new Date(range.to.getTime() + 86_400_000);
  const [bookings, blocks] = await Promise.all([
    db.booking.findMany({
      where: { courtId, status: { not: "CANCELLED" }, startAt: { lt: padTo }, endAt: { gt: padFrom } },
      select: { startAt: true, endAt: true, bufferMinutes: true },
    }),
    db.courtBlock.findMany({ where: { courtId, startAt: { lt: padTo }, endAt: { gt: padFrom } }, select: { startAt: true, endAt: true } }),
  ]);
  const input: EngineInput = {
    timezone: opts.timezone,
    now: opts.now ?? new Date(),
    rules: opts.rules,
    allowPast: opts.allowPast,
    court: {
      status: court.status,
      defaultDurationMinutes: court.defaultDurationMinutes,
      bufferMinutes: court.bufferMinutes,
      minAdvanceMinutes: court.minAdvanceMinutes,
      maxAdvanceDays: court.maxAdvanceDays,
    },
    defaults: { minAdvanceMinutes: settings.minAdvanceMinutes, maxAdvanceDays: settings.maxAdvanceDays },
    schedules: court.schedules,
    bookings,
    blocks,
  };
  return { court, input };
}

export function assertDate(date: string) {
  if (!isLocalDate(date)) throw badRequest("date must be YYYY-MM-DD");
  return date;
}

export async function getDaySlots(
  db: AvailabilityDb,
  courtId: string,
  date: string,
  opts: { timezone: string; rules: "public" | "admin"; allowPast?: boolean; now?: Date },
) {
  assertDate(date);
  const { court, input } = await engineInputFor(db, courtId, dayBounds(date, opts.timezone), opts);
  const priced = (minutes: number) => court.hourlyPrice.mul(minutes).div(60).toDecimalPlaces(2).toString();
  return {
    court: { id: court.id, name: court.name, sportType: court.sportType, hourlyPrice: court.hourlyPrice.toString() },
    date,
    slots: computeSlots(input, date).map((s) => ({ ...s, price: priced(court.defaultDurationMinutes) })),
  };
}

export async function getDaySlotsForAllCourts(
  db: AvailabilityDb,
  date: string,
  opts: { timezone: string; rules: "public" | "admin"; allowPast?: boolean; now?: Date },
) {
  const courts = await db.court.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true } });
  return Promise.all(courts.map((c) => getDaySlots(db, c.id, date, opts)));
}

