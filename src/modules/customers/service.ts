import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { recordAudit } from "@/modules/audit";
import type { TenantContext } from "@/modules/auth/session";
import { customerInputSchema } from "@/modules/customers/resolve";
import { conflict, notFound, validationError } from "@/shared/errors/app-error";
import { parse } from "@/shared/http/validate";
import { normalizeBrazilianMobile } from "@/shared/utils/phone";

const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function listCustomers(ctx: TenantContext, query: unknown) {
  const q = parse(listSchema, query);
  const digits = q.q?.replace(/\D/g, "");
  const where: Prisma.CustomerWhereInput = {
    anonymizedAt: null,
    ...(q.q
      ? {
          OR: [
            { name: { contains: q.q, mode: "insensitive" } },
            { email: { contains: q.q, mode: "insensitive" } },
            ...(digits && digits.length >= 3 ? [{ phoneNormalized: { contains: digits } }] : []),
          ],
        }
      : {}),
  };
  const [total, items] = await Promise.all([
    ctx.db.customer.count({ where }),
    ctx.db.customer.findMany({
      where,
      orderBy: { name: "asc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      select: { id: true, name: true, phone: true, email: true, createdAt: true, _count: { select: { bookings: true } } },
    }),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function getCustomer(ctx: TenantContext, id: string) {
  const customer = await ctx.db.customer.findFirst({
    where: { id },
    include: {
      bookings: {
        orderBy: { startAt: "desc" },
        take: 50,
        select: { id: true, startAt: true, endAt: true, status: true, totalAmount: true, cancelledLate: true, court: { select: { name: true } } },
      },
    },
  });
  if (!customer) throw notFound("Customer not found");
  return customer;
}

function normalized(input: z.infer<typeof customerInputSchema>) {
  const phoneNormalized = normalizeBrazilianMobile(input.phone);
  if (!phoneNormalized) throw validationError([{ path: ["phone"], message: "Invalid Brazilian mobile number" }]);
  return phoneNormalized;
}

const isDuplicate = (err: unknown) => (err as { code?: string }).code === "P2002";

export async function createCustomer(ctx: TenantContext, input: unknown) {
  const data = parse(customerInputSchema, input);
  const phoneNormalized = normalized(data);
  try {
    const customer = await ctx.db.customer.create({ data: { name: data.name, phone: data.phone, phoneNormalized, email: data.email ?? null } as never });
    await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "customer.created", entityType: "customer", entityId: customer.id });
    return customer;
  } catch (err) {
    if (isDuplicate(err)) throw conflict("A customer with this phone already exists");
    throw err;
  }
}

export async function updateCustomer(ctx: TenantContext, id: string, input: unknown) {
  const data = parse(customerInputSchema, input);
  const before = await getCustomer(ctx, id);
  if (before.anonymizedAt) throw conflict("Anonymized customers cannot be edited");
  const phoneNormalized = normalized(data);
  try {
    await ctx.db.customer.update({ where: { id }, data: { name: data.name, phone: data.phone, phoneNormalized, email: data.email ?? null } });
  } catch (err) {
    if (isDuplicate(err)) throw conflict("A customer with this phone already exists");
    throw err;
  }
  await recordAudit({
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    action: "customer.updated",
    entityType: "customer",
    entityId: id,
    oldValues: { name: before.name, phone: before.phone, email: before.email },
    newValues: { name: data.name, phone: data.phone, email: data.email ?? null },
  });
  return getCustomer(ctx, id);
}

export async function anonymizeCustomer(ctx: TenantContext, id: string) {
  const customer = await getCustomer(ctx, id);
  if (customer.anonymizedAt) return customer;
  const upcoming = await ctx.db.booking.count({ where: { customerId: id, status: "CONFIRMED", endAt: { gt: new Date() } } });
  if (upcoming > 0) throw conflict("Customer has upcoming bookings; cancel them first");

  await ctx.db.customer.update({
    where: { id },
    data: { name: "Cliente anonimizado", phone: "", phoneNormalized: `anonymized:${id}`, email: null, anonymizedAt: new Date() },
  });
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "customer.anonymized", entityType: "customer", entityId: id });
  return getCustomer(ctx, id);
}
