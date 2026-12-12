import { isExclusionViolation } from "@/infrastructure/database/errors";
import { lockCourt } from "@/infrastructure/database/locks";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/modules/audit";
import type { TenantContext } from "@/modules/auth/session";
import { removeImage, uploadImage } from "@/modules/storage/images";
import { parse } from "@/shared/http/validate";
import { badRequest, conflict, forbidden, notFound, planLimit, validationError } from "@/shared/errors/app-error";
import { blockOptionsSchema, blockSchema, courtFields, courtSchema, durationsMessage, durationsValid, scheduleSchema } from "./schemas";

const DEFAULT_OPEN = 8 * 60;
const DEFAULT_CLOSE = 22 * 60;

const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

export const listCourts = (ctx: TenantContext) =>
  ctx.db.court.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } });

export async function getCourt(ctx: TenantContext, id: string) {
  const court = await ctx.db.court.findFirst({
    where: { id, deletedAt: null },
    include: { schedules: { orderBy: { dayOfWeek: "asc" } } },
  });
  if (!court) throw notFound("Court not found");
  return court;
}

async function assertCourtLimit(ctx: TenantContext) {
  const sub = await ctx.db.tenantSubscription.findFirst();
  const plan = sub?.planId ? await prisma.plan.findUnique({ where: { id: sub.planId } }) : null;
  if (plan?.maxCourts == null) return;
  if ((await ctx.db.court.count({ where: { deletedAt: null } })) >= plan.maxCourts) {
    throw planLimit(`Your plan allows up to ${plan.maxCourts} courts`);
  }
}

export async function createCourt(ctx: TenantContext, input: unknown) {
  const data = parse(courtSchema, input);
  await assertCourtLimit(ctx);
  const court = await ctx.db.$transaction(async (tx) => {
    const created = await tx.court.create({ data: { ...data, tenantId: ctx.tenantId } as never });
    await tx.courtSchedule.createMany({
      data: Array.from({ length: 7 }, (_, dayOfWeek) => ({
        tenantId: ctx.tenantId,
        courtId: created.id,
        dayOfWeek,
        openingMinute: DEFAULT_OPEN,
        closingMinute: DEFAULT_CLOSE,
        isAvailable: true,
      })) as never,
    });
    return created;
  });
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "court.created", entityType: "court", entityId: court.id, newValues: plain(data) });
  return court;
}

export async function updateCourt(ctx: TenantContext, id: string, input: unknown) {
  const current = await getCourt(ctx, id);
  const patch = parse(courtFields.partial(), input);
  const merged = parse(courtFields, { ...current, hourlyPrice: current.hourlyPrice.toString(), ...patch });
  if (!durationsValid(merged)) throw validationError([durationsMessage]);
  const updated = await ctx.db.court.update({ where: { id }, data: merged });
  await recordAudit({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    action: "court.updated",
    entityType: "court",
    entityId: id,
    oldValues: plain({ ...current, schedules: undefined }),
    newValues: plain(merged),
  });
  return updated;
}

export async function deleteCourt(ctx: TenantContext, id: string) {
  const court = await getCourt(ctx, id);
  const upcoming = await ctx.db.booking.count({ where: { courtId: id, status: { not: "CANCELLED" }, endAt: { gt: new Date() } } });
  if (upcoming > 0) throw conflict("Court has upcoming bookings", { upcomingBookings: upcoming });
  await ctx.db.court.update({ where: { id }, data: { deletedAt: new Date(), status: "INACTIVE" } });
  await removeImage(court.imageUrl);
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "court.deleted", entityType: "court", entityId: id, oldValues: plain({ name: court.name }) });
}

export async function setCourtSchedule(ctx: TenantContext, id: string, input: unknown) {
  await getCourt(ctx, id);
  const days = parse(scheduleSchema, input);
  await ctx.db.$transaction(async (tx) => {
    await tx.courtSchedule.deleteMany({ where: { courtId: id } });
    await tx.courtSchedule.createMany({ data: days.map((d) => ({ ...d, tenantId: ctx.tenantId, courtId: id })) as never });
  });
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "court.schedule_updated", entityType: "court", entityId: id, newValues: plain(days) });
  return getCourt(ctx, id);
}

export async function setCourtImage(ctx: TenantContext, id: string, file: File | Blob | null | undefined) {
  const court = await getCourt(ctx, id);
  const url = await uploadImage(ctx.tenantId, "courts", file);
  await ctx.db.court.update({ where: { id }, data: { imageUrl: url } });
  await removeImage(court.imageUrl);
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "court.image_updated", entityType: "court", entityId: id });
  return url;
}

export async function listBlocks(ctx: TenantContext, courtId: string) {
  await getCourt(ctx, courtId);
  return ctx.db.courtBlock.findMany({ where: { courtId, endAt: { gt: new Date() } }, orderBy: { startAt: "asc" } });
}

export async function findBlockConflicts(ctx: TenantContext, courtId: string, startAt: Date, endAt: Date) {
  return ctx.db.booking.findMany({
    where: { courtId, status: { not: "CANCELLED" }, startAt: { lt: endAt }, endAt: { gt: startAt } },
    include: { customer: { select: { name: true, phone: true } } },
    orderBy: { startAt: "asc" },
  });
}

export async function createBlock(ctx: TenantContext, courtId: string, input: unknown, options: unknown = {}) {
  await getCourt(ctx, courtId);
  const data = parse(blockSchema, input);
  const opts = parse(blockOptionsSchema, options);
  if (data.endAt <= data.startAt) throw badRequest("Block must end after it starts");
  if (data.endAt <= new Date()) throw badRequest("Block must end in the future");
  if (opts.cancelAffected && !ctx.permissions.has("bookings.cancel")) throw forbidden();

  try {
    const { block, cancelled } = await ctx.db.$transaction(async (tx) => {
      await lockCourt(tx, courtId);
      const affected = await tx.booking.findMany({
        where: { courtId, status: { not: "CANCELLED" }, startAt: { lt: data.endAt }, endAt: { gt: data.startAt } },
        include: { customer: { select: { name: true } } },
        orderBy: { startAt: "asc" },
      });
      if (affected.length > 0 && !opts.cancelAffected) {
        throw conflict("Block overlaps existing bookings", {
          bookings: affected.map((b) => ({ id: b.id, startAt: b.startAt, endAt: b.endAt, customer: b.customer.name })),
        });
      }
      if (affected.length > 0) {
        if (!opts.cancellationReason) throw validationError([{ path: ["cancellationReason"], message: "Required" }]);
        const now = new Date();
        await tx.booking.updateMany({
          where: { id: { in: affected.map((b) => b.id) } },
          data: { status: "CANCELLED", cancelledAt: now, cancellationReason: opts.cancellationReason },
        });
        await tx.bookingEvent.createMany({
          data: affected.map((b) => ({
            tenantId: ctx.tenantId,
            bookingId: b.id,
            userId: ctx.userId,
            type: "CANCELLED" as const,
            data: { reason: opts.cancellationReason, cause: "court_block" },
          })) as never,
        });
      }
      const created = await tx.courtBlock.create({ data: { ...data, courtId, createdById: ctx.userId, tenantId: ctx.tenantId } as never });
      return { block: created, cancelled: affected.map((b) => b.id) };
    });
    await recordAudit({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: "court.block_created",
      entityType: "court_block",
      entityId: block.id,
      newValues: plain({ ...data, cancelledBookings: cancelled }),
    });
    return { block, cancelledBookings: cancelled };
  } catch (err) {
    if (isExclusionViolation(err)) throw conflict("Block overlaps another block");
    throw err;
  }
}

export async function removeBlock(ctx: TenantContext, courtId: string, blockId: string) {
  const removed = await ctx.db.courtBlock.deleteMany({ where: { id: blockId, courtId } });
  if (removed.count === 0) throw notFound("Block not found");
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "court.block_removed", entityType: "court_block", entityId: blockId });
}
