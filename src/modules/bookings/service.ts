import { randomBytes, randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { isExclusionViolation } from "@/infrastructure/database/errors";
import { lockCourt } from "@/infrastructure/database/locks";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/modules/audit";
import type { TenantContext } from "@/modules/auth/session";
import { checkWindow, type WindowProblem } from "@/modules/availability/engine";
import { engineInputFor, type AvailabilityDb } from "@/modules/availability/service";
import { findOrCreateCustomer } from "@/modules/customers/resolve";
import { AppError, conflict, forbidden, notFound, validationError } from "@/shared/errors/app-error";
import { parse } from "@/shared/http/validate";
import { localMinuteToUtc, addDays, localToUtc, utcToLocalInput } from "@/shared/utils/time";
import { repeatDates } from "./recurrence";
import { cancelBookingSchema, createBookingSchema, createRecurringBookingSchema, listBookingsSchema, statusSchema, updateBookingSchema } from "./schemas";

const MINUTE = 60_000;
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));
const newToken = () => randomBytes(16).toString("hex");

type Tx = Parameters<Parameters<TenantContext["db"]["$transaction"]>[0]>[0];

async function validatePlacement(
  tx: Tx,
  ctx: TenantContext,
  courtId: string,
  start: Date,
  end: Date,
  now: Date,
) {
  const durationMinutes = (end.getTime() - start.getTime()) / MINUTE;
  const { court, input } = await engineInputFor(tx as AvailabilityDb, courtId, { from: start, to: end }, {
    timezone: ctx.timezone ?? "America/Sao_Paulo",
    rules: "admin",
    allowPast: ctx.permissions.has("bookings.backdate"),
    now,
  });
  if (durationMinutes < court.minDurationMinutes || durationMinutes > court.maxDurationMinutes) {
    throw validationError([{ path: ["durationMinutes"], message: `Duration must be between ${court.minDurationMinutes} and ${court.maxDurationMinutes} minutes` }]);
  }
  const problem: WindowProblem | null = checkWindow(input, start, end);
  if (problem === "PAST") throw forbidden("Creating or moving bookings into the past requires permission");
  if (problem) throw validationError([{ path: ["startAt"], message: problem }]);
  const block = await tx.courtBlock.findFirst({ where: { courtId, startAt: { lt: end }, endAt: { gt: start } } });
  if (block) throw conflict("Court is blocked in this period");
  return court;
}

const priceFor = (hourly: Prisma.Decimal, minutes: number) => hourly.mul(minutes).div(60).toDecimalPlaces(2);

type Placement = {
  courtId: string;
  start: Date;
  end: Date;
  customerId?: string;
  customer?: Parameters<typeof findOrCreateCustomer>[1];
  totalAmount?: string;
  notes?: string | null;
  recurrenceGroupId?: string;
};

async function placeBooking(ctx: TenantContext, p: Placement, now: Date) {
  const minutes = (p.end.getTime() - p.start.getTime()) / MINUTE;
  try {
    const booking = await ctx.db.$transaction(async (tx) => {
      await lockCourt(tx, p.courtId);
      const court = await validatePlacement(tx, ctx, p.courtId, p.start, p.end, now);

      let customerId = p.customerId;
      if (customerId) {
        if (!(await tx.customer.findFirst({ where: { id: customerId }, select: { id: true } }))) throw notFound("Customer not found");
      } else {
        customerId = (await findOrCreateCustomer(tx, p.customer)).id;
      }

      const created = await tx.booking.create({
        data: {
          tenantId: ctx.tenantId,
          courtId: court.id,
          customerId,
          startAt: p.start,
          endAt: p.end,
          bufferMinutes: court.bufferMinutes,
          totalAmount: p.totalAmount ?? priceFor(court.hourlyPrice, minutes),
          source: "ADMIN",
          publicToken: newToken(),
          notes: p.notes ?? null,
          recurrenceGroupId: p.recurrenceGroupId ?? null,
          createdById: ctx.userId,
        } as never,
      });
      await tx.bookingEvent.create({
        data: {
          tenantId: ctx.tenantId,
          bookingId: created.id,
          userId: ctx.userId,
          type: "CREATED",
          data: plain({ source: "ADMIN", startAt: p.start, endAt: p.end, ...(p.recurrenceGroupId ? { recurrenceGroupId: p.recurrenceGroupId } : {}) }),
        } as never,
      });
      return created;
    });
    await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "booking.created", entityType: "booking", entityId: booking.id, newValues: plain({ courtId: booking.courtId, startAt: booking.startAt, endAt: booking.endAt, totalAmount: booking.totalAmount }) });
    return booking;
  } catch (err) {
    if (isExclusionViolation(err)) throw conflict("Time slot is no longer available");
    throw err;
  }
}

export async function createBooking(ctx: TenantContext, input: unknown, now = new Date()) {
  const data = parse(createBookingSchema, input);
  const end = new Date(data.startAt.getTime() + data.durationMinutes * MINUTE);
  return placeBooking(ctx, { courtId: data.courtId, start: data.startAt, end, customerId: data.customerId, customer: data.customer, totalAmount: data.totalAmount, notes: data.notes }, now);
}

export type SkipReason = "NO_SUCH_DATE" | "CONFLICT" | "BLOCKED" | "PAST" | WindowProblem | "DURATION";
export type Skipped = { date: string | null; month: string; reason: SkipReason };

function validationReason(err: AppError): SkipReason {
  const detail = (err.details as { path?: unknown[]; message?: string }[] | undefined)?.[0];
  if (detail?.path?.[0] === "durationMinutes") return "DURATION";
  return (detail?.message as WindowProblem | undefined) ?? "CLOSED";
}

function skipReasonOf(err: unknown): SkipReason | null {
  if (!(err instanceof AppError)) return null;
  if (err.status === 403) return "PAST";
  if (err.status === 409) return err.message.includes("blocked") ? "BLOCKED" : "CONFLICT";
  return err.status === 422 ? validationReason(err) : null;
}

// The first date must succeed (it is what the user picked); every later date is tried on its own so one busy day never blocks the rest.
export async function createRecurringBookings(ctx: TenantContext, input: unknown, now = new Date()) {
  const data = parse(createRecurringBookingSchema, input);
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const minutes = data.durationMinutes;
  const local = utcToLocalInput(data.startAt, tz);
  const [firstDate, time] = [local.slice(0, 10), local.slice(11, 16)];
  const recurrenceGroupId = randomUUID();
  const base = { courtId: data.courtId, totalAmount: data.totalAmount, notes: data.notes };

  const first = await placeBooking(ctx, { ...base, start: data.startAt, end: new Date(data.startAt.getTime() + minutes * MINUTE), customerId: data.customerId, customer: data.customer, recurrenceGroupId }, now);
  const bookings = [first];
  const skipped: Skipped[] = [];

  for (const repeat of repeatDates(firstDate, data.recurrence.frequency, data.recurrence.repeats)) {
    if (repeat.date === null) {
      skipped.push({ date: null, month: repeat.month, reason: "NO_SUCH_DATE" });
      continue;
    }
    const start = localToUtc(`${repeat.date}T${time}`, tz)!;
    try {
      bookings.push(await placeBooking(ctx, { ...base, start, end: new Date(start.getTime() + minutes * MINUTE), customerId: first.customerId, recurrenceGroupId }, now));
    } catch (err) {
      const reason = skipReasonOf(err);
      if (!reason) throw err;
      skipped.push({ date: repeat.date, month: repeat.date.slice(0, 7), reason });
    }
  }
  return { recurrenceGroupId, bookings, skipped };
}

export async function listSeries(ctx: TenantContext, recurrenceGroupId: string) {
  const bookings = await ctx.db.booking.findMany({
    where: { recurrenceGroupId },
    orderBy: { startAt: "asc" },
    include: { customer: true, court: { select: { id: true, name: true } } },
  });
  if (bookings.length === 0) throw notFound("Series not found");
  return bookings;
}

export async function getBooking(ctx: TenantContext, id: string) {
  const booking = await ctx.db.booking.findFirst({
    where: { id },
    include: { customer: true, court: { select: { id: true, name: true } }, events: { orderBy: { createdAt: "asc" } } },
  });
  if (!booking) throw notFound("Booking not found");
  return booking;
}

export async function updateBooking(ctx: TenantContext, id: string, input: unknown, now = new Date()) {
  const patch = parse(updateBookingSchema, input);
  const before = await getBooking(ctx, id);
  if (before.status !== "CONFIRMED") throw conflict("Only confirmed bookings can be edited");

  const currentMinutes = (before.endAt.getTime() - before.startAt.getTime()) / MINUTE;
  const courtId = patch.courtId ?? before.courtId;
  const start = patch.startAt ?? before.startAt;
  const minutes = patch.durationMinutes ?? currentMinutes;
  const end = new Date(start.getTime() + minutes * MINUTE);
  const placementChanged = courtId !== before.courtId || start.getTime() !== before.startAt.getTime() || minutes !== currentMinutes;

  try {
    const updated = await ctx.db.$transaction(async (tx) => {
      let bufferMinutes = before.bufferMinutes;
      let totalAmount: Prisma.Decimal | string = patch.totalAmount ?? before.totalAmount;
      if (placementChanged) {
        await lockCourt(tx, courtId);
        const court = await validatePlacement(tx, ctx, courtId, start, end, now);
        bufferMinutes = court.bufferMinutes;
        if (patch.totalAmount === undefined && (courtId !== before.courtId || minutes !== currentMinutes)) {
          totalAmount = priceFor(court.hourlyPrice, minutes);
        }
      }
      const row = await tx.booking.update({
        where: { id },
        data: { courtId, startAt: start, endAt: end, bufferMinutes, totalAmount, ...(patch.notes !== undefined ? { notes: patch.notes } : {}) },
      });
      await tx.bookingEvent.create({
        data: {
          tenantId: ctx.tenantId,
          bookingId: id,
          userId: ctx.userId,
          type: "UPDATED",
          data: plain({
            before: { courtId: before.courtId, startAt: before.startAt, endAt: before.endAt, totalAmount: before.totalAmount, notes: before.notes },
            after: { courtId, startAt: start, endAt: end, totalAmount, notes: row.notes },
          }),
        } as never,
      });
      return row;
    });
    await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "booking.updated", entityType: "booking", entityId: id, oldValues: plain({ startAt: before.startAt, endAt: before.endAt, courtId: before.courtId, totalAmount: before.totalAmount }), newValues: plain({ startAt: updated.startAt, endAt: updated.endAt, courtId: updated.courtId, totalAmount: updated.totalAmount }) });
    return updated;
  } catch (err) {
    if (isExclusionViolation(err)) throw conflict("Time slot is no longer available");
    throw err;
  }
}

export async function cancelBooking(ctx: TenantContext, id: string, input: unknown, now = new Date()) {
  const { reason } = parse(cancelBookingSchema, input);
  const booking = await getBooking(ctx, id);
  if (booking.status !== "CONFIRMED") throw conflict("Only confirmed bookings can be cancelled");

  const settings = await ctx.db.tenantSettings.findFirstOrThrow();
  const hoursUntilStart = (booking.startAt.getTime() - now.getTime()) / 3_600_000;
  const late = settings.cancellationNoticeHours === 0 ? hoursUntilStart < 0 : hoursUntilStart < settings.cancellationNoticeHours;
  if (late && !ctx.permissions.has("bookings.cancel_late")) throw forbidden("Cancelling after the notice deadline requires permission");

  const claimed = await ctx.db.booking.updateMany({
    where: { id, status: "CONFIRMED" },
    data: { status: "CANCELLED", cancelledAt: now, cancellationReason: reason, cancelledLate: late },
  });
  if (claimed.count !== 1) throw conflict("Booking was already changed");
  await ctx.db.bookingEvent.create({
    data: { tenantId: ctx.tenantId, bookingId: id, userId: ctx.userId, type: "CANCELLED", data: { reason, late } } as never,
  });
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "booking.cancelled", entityType: "booking", entityId: id, newValues: { reason, late } });
  return getBooking(ctx, id);
}

export async function setBookingStatus(ctx: TenantContext, id: string, input: unknown, now = new Date()) {
  const { status } = parse(statusSchema, input);
  const booking = await getBooking(ctx, id);
  if (booking.status === "CANCELLED") throw conflict("Cancelled bookings cannot change status");
  if (booking.status === status) return booking;
  if (booking.startAt > now) throw conflict("Booking has not started yet");

  const claimed = await ctx.db.booking.updateMany({ where: { id, status: booking.status }, data: { status } });
  if (claimed.count !== 1) throw conflict("Booking was already changed");
  await ctx.db.bookingEvent.create({
    data: { tenantId: ctx.tenantId, bookingId: id, userId: ctx.userId, type: "STATUS_CHANGED", data: { from: booking.status, to: status } } as never,
  });
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "booking.status_changed", entityType: "booking", entityId: id, oldValues: { status: booking.status }, newValues: { status } });
  return getBooking(ctx, id);
}

type ListQuery = ReturnType<typeof listBookingsSchema.parse>;

function customerFilter(q: string): Prisma.BookingWhereInput {
  const digits = q.replace(/\D/g, "");
  return {
    customer: {
      OR: [{ name: { contains: q, mode: "insensitive" } }, ...(digits.length >= 3 ? [{ phoneNormalized: { contains: digits } }] : [])],
    },
  };
}

function startRange(q: ListQuery, tz: string): Prisma.BookingWhereInput {
  if (!q.from && !q.to) return {};
  return {
    startAt: {
      ...(q.from ? { gte: localMinuteToUtc(q.from, 0, tz) } : {}),
      ...(q.to ? { lt: localMinuteToUtc(addDays(q.to, 1), 0, tz) } : {}),
    },
  };
}

export async function listBookings(ctx: TenantContext, query: unknown) {
  const q = parse(listBookingsSchema, query);
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const where: Prisma.BookingWhereInput = {
    ...(q.courtId ? { courtId: q.courtId } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...startRange(q, tz),
    ...(q.q ? customerFilter(q.q) : {}),
  };
  const [total, items] = await Promise.all([
    ctx.db.booking.count({ where }),
    ctx.db.booking.findMany({
      where,
      orderBy: { startAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
        totalAmount: true,
        source: true,
        cancelledLate: true,
        notes: true,
        recurrenceGroupId: true,
        court: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true, phone: true } },
      },
    }),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function completeFinishedBookings(now = new Date()) {
  const finished = await prisma.booking.findMany({
    where: { status: "CONFIRMED", endAt: { lt: now } },
    select: { id: true, tenantId: true },
    take: 1000,
  });
  if (finished.length === 0) return { completed: 0 };
  const claimed = await prisma.booking.updateManyAndReturn({
    where: { id: { in: finished.map((b) => b.id) }, status: "CONFIRMED" },
    data: { status: "COMPLETED" },
    select: { id: true, tenantId: true },
  });
  await prisma.bookingEvent.createMany({
    data: claimed.map((b) => ({ tenantId: b.tenantId, bookingId: b.id, type: "STATUS_CHANGED" as const, data: { from: "CONFIRMED", to: "COMPLETED", system: true } })),
  });
  return { completed: claimed.length };
}
