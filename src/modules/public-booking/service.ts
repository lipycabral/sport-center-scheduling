import { randomBytes } from "node:crypto";
import { z } from "zod";
import { isExclusionViolation } from "@/infrastructure/database/errors";
import { lockCourt } from "@/infrastructure/database/locks";
import { tenantDb } from "@/infrastructure/database/tenant-db";
import { rateLimit } from "@/infrastructure/security/rate-limit";
import { prisma } from "@/lib/prisma";
import { checkWindow, computeSlots } from "@/modules/availability/engine";
import { engineInputFor, getDaySlots, type AvailabilityDb } from "@/modules/availability/service";
import { customerInputSchema, findOrCreateCustomer } from "@/modules/customers/resolve";
import { accessState } from "@/modules/subscriptions/access";
import { resolveTenantByHost } from "@/modules/tenants/resolve-host";
import { conflict, forbidden, notFound, validationError } from "@/shared/errors/app-error";
import { parse } from "@/shared/http/validate";
import { normalizeBrazilianMobile } from "@/shared/utils/phone";
import { localDateOf } from "@/shared/utils/time";

const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

function buildPublic(tenant: NonNullable<Awaited<ReturnType<typeof resolveTenantByHost>>>["tenant"], access: { canWrite: boolean } | null) {
  if (access?.canWrite === false) throw forbidden("Online booking is unavailable");
  return { tenant, settings: tenant.settings, db: tenantDb(tenant.id), timezone: tenant.timezone };
}

export async function resolvePublicTenant(host: string | null | undefined) {
  const resolved = await resolveTenantByHost(host);
  if (!resolved) throw notFound("Establishment not found");
  const built = buildPublic(resolved.tenant, resolved.access);
  return { ...built, settings: built.settings ?? (await prisma.tenantSettings.findFirstOrThrow({ where: { tenantId: built.tenant.id } })) };
}

async function resolvePublicTenantByToken(token: string) {
  const parsed = tokenSchema.safeParse(token);
  if (!parsed.success) throw notFound("Booking not found");
  const row = await prisma.booking.findUnique({ where: { publicToken: parsed.data }, select: { tenantId: true } });
  if (!row) throw notFound("Booking not found");
  const tenant = await prisma.tenant.findFirst({ where: { id: row.tenantId, status: "ACTIVE" }, include: { settings: true, subscription: true } });
  if (!tenant) throw notFound("Booking not found");
  const { subscription, ...rest } = tenant;
  const built = buildPublic(rest, subscription ? accessState(subscription) : null);
  return { ...built, settings: built.settings ?? (await prisma.tenantSettings.findFirstOrThrow({ where: { tenantId: tenant.id } })) };
}

type Public = Awaited<ReturnType<typeof resolvePublicTenant>>;
const tokenSchema = z.string().regex(/^[0-9a-f]{32}$/);

export async function getPublicInfo(host: string | null | undefined) {
  const p = await resolvePublicTenant(host);
  const courts = await p.db.court.findMany({
    where: { deletedAt: null, status: "ACTIVE" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, sportType: true, description: true, imageUrl: true, hourlyPrice: true, defaultDurationMinutes: true },
  });
  const theme = (p.settings.publicTheme ?? {}) as { primaryColor?: string };
  return {
    tenant: { name: p.tenant.name, logoUrl: p.tenant.logoUrl, phone: p.tenant.phone, address: p.tenant.address, timezone: p.timezone },
    settings: {
      description: p.settings.description,
      cancellationPolicy: p.settings.cancellationPolicy,
      cancellationNoticeHours: p.settings.cancellationNoticeHours,
      privacyPolicy: p.settings.privacyPolicy,
      primaryColor: theme.primaryColor ?? "#16a34a",
    },
    courts,
  };
}

export async function getPublicSlots(host: string | null | undefined, courtId: string, date: string, now = new Date()) {
  const p = await resolvePublicTenant(host);
  const day = await getDaySlots(p.db, courtId, date, { timezone: p.timezone, rules: "public", now });
  return { ...day, slots: day.slots.map((s) => ({ startAt: s.startAt, endAt: s.endAt, status: s.status === "AVAILABLE" ? "AVAILABLE" : "UNAVAILABLE", price: s.price })) };
}

const publicBookingSchema = z.object({
  courtId: z.string().uuid(),
  startAt: z.coerce.date(),
  customer: customerInputSchema,
});

export async function createPublicBooking(host: string | null | undefined, ip: string, input: unknown, now = new Date()) {
  const p = await resolvePublicTenant(host);
  const data = parse(publicBookingSchema, input);
  const phone = normalizeBrazilianMobile(data.customer.phone);
  if (!phone) throw validationError([{ path: ["customer", "phone"], message: "Invalid Brazilian mobile number" }]);

  await rateLimit(`public-booking:ip:${ip}`, 20, 3600, now);
  await rateLimit(`public-booking:phone:${p.tenant.id}:${phone}`, 10, 3600, now);

  try {
    const booking = await p.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${p.tenant.id}:${phone}`}, 0))`;
      await lockCourt(tx, data.courtId);

      const { court, input: engine } = await engineInputFor(tx as AvailabilityDb, data.courtId, { from: data.startAt, to: new Date(data.startAt.getTime() + 86_400_000) }, { timezone: p.timezone, rules: "public", now });
      if (court.status !== "ACTIVE") throw conflict("Time slot is no longer available");

      const slot = computeSlots(engine, localDateOf(data.startAt, p.timezone)).find((s) => s.startAt.getTime() === data.startAt.getTime());
      if (!slot) throw validationError([{ path: ["startAt"], message: "INVALID_SLOT" }]);
      if (slot.status !== "AVAILABLE") throw conflict("Time slot is no longer available");
      if (checkWindow(engine, slot.startAt, slot.endAt)) throw conflict("Time slot is no longer available");

      const existing = await tx.customer.findFirst({ where: { phoneNormalized: phone }, select: { id: true } });
      if (existing) {
        const active = await tx.booking.count({ where: { customerId: existing.id, status: "CONFIRMED", startAt: { gt: now } } });
        if (active >= p.settings.maxActiveBookingsPerPhone) throw conflict("Active bookings limit reached for this phone");
      }
      const customer = await findOrCreateCustomer(tx, data.customer);

      const minutes = court.defaultDurationMinutes;
      const created = await tx.booking.create({
        data: {
          tenantId: p.tenant.id,
          courtId: court.id,
          customerId: customer.id,
          startAt: slot.startAt,
          endAt: slot.endAt,
          bufferMinutes: court.bufferMinutes,
          totalAmount: court.hourlyPrice.mul(minutes).div(60).toDecimalPlaces(2),
          source: "PUBLIC",
          publicToken: randomBytes(16).toString("hex"),
        } as never,
      });
      await tx.bookingEvent.create({
        data: { tenantId: p.tenant.id, bookingId: created.id, type: "CREATED", data: plain({ source: "PUBLIC", startAt: slot.startAt, endAt: slot.endAt }) } as never,
      });
      return created;
    });
    return { token: booking.publicToken };
  } catch (err) {
    if (isExclusionViolation(err)) throw conflict("Time slot is no longer available");
    throw err;
  }
}

async function bookingByToken(p: Public, token: string) {
  const parsed = tokenSchema.safeParse(token);
  if (!parsed.success) throw notFound("Booking not found");
  const booking = await p.db.booking.findFirst({
    where: { publicToken: parsed.data },
    include: { court: { select: { name: true } }, customer: { select: { name: true } } },
  });
  if (!booking) throw notFound("Booking not found");
  return booking;
}

function cancellationDeadline(p: Public, startAt: Date) {
  return new Date(startAt.getTime() - p.settings.cancellationNoticeHours * 3_600_000);
}

async function viewBooking(p: Public, token: string, now: Date) {
  const b = await bookingByToken(p, token);
  const deadline = cancellationDeadline(p, b.startAt);
  return {
    token: b.publicToken,
    status: b.status,
    startAt: b.startAt,
    endAt: b.endAt,
    totalAmount: b.totalAmount.toString(),
    court: b.court.name,
    customerName: b.customer.name,
    canCancel: b.status === "CONFIRMED" && b.startAt > now && now <= deadline,
    cancellationDeadline: deadline,
    tenant: { name: p.tenant.name, phone: p.tenant.phone, timezone: p.timezone, cancellationPolicy: p.settings.cancellationPolicy },
  };
}

async function cancelBooking(p: Public, ip: string, token: string, now: Date) {
  await rateLimit(`public-cancel:ip:${ip}`, 20, 3600, now);
  const b = await bookingByToken(p, token);
  if (b.status !== "CONFIRMED") throw conflict("Only confirmed bookings can be cancelled");
  if (b.startAt <= now || now > cancellationDeadline(p, b.startAt)) throw forbidden("The cancellation deadline has passed");

  const claimed = await p.db.booking.updateMany({
    where: { id: b.id, status: "CONFIRMED" },
    data: { status: "CANCELLED", cancelledAt: now, cancellationReason: "Cancelled by customer", cancelledLate: false },
  });
  if (claimed.count !== 1) throw conflict("Booking was already changed");
  await p.db.bookingEvent.create({
    data: { tenantId: p.tenant.id, bookingId: b.id, type: "CANCELLED", data: { reason: "Cancelled by customer", by: "customer" } } as never,
  });
  return viewBooking(p, token, now);
}

export async function getPublicBooking(host: string | null | undefined, token: string, now = new Date()) {
  return viewBooking(await resolvePublicTenant(host), token, now);
}

export async function cancelPublicBooking(host: string | null | undefined, ip: string, token: string, now = new Date()) {
  return cancelBooking(await resolvePublicTenant(host), ip, token, now);
}

export async function getPublicBookingByToken(token: string, now = new Date()) {
  return viewBooking(await resolvePublicTenantByToken(token), token, now);
}

export async function cancelPublicBookingByToken(ip: string, token: string, now = new Date()) {
  return cancelBooking(await resolvePublicTenantByToken(token), ip, token, now);
}
