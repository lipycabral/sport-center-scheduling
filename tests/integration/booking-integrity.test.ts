import { beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { isExclusionViolation } from "@/infrastructure/database/errors";
import { bookingData, createCourt, createCustomer, createTenant, hour } from "../support/factories";

let ctx: { tenantId: string; courtId: string; customerId: string };

beforeAll(async () => {
  const tenant = await createTenant();
  const court = await createCourt(tenant.id);
  const customer = await createCustomer(tenant.id);
  ctx = { tenantId: tenant.id, courtId: court.id, customerId: customer.id };
});

const book = (c: typeof ctx, s: Date, e: Date, over = {}) => prisma.booking.create({ data: bookingData(c, s, e, over) });

describe("booking overlap constraint", () => {
  it("lets exactly one of many concurrent bookings win", async () => {
    const tenant = await createTenant();
    const court = await createCourt(tenant.id);
    const customer = await createCustomer(tenant.id);
    const c = { tenantId: tenant.id, courtId: court.id, customerId: customer.id };
    const results = await Promise.allSettled(Array.from({ length: 30 }, () => book(c, hour(10), hour(11))));
    const ok = results.filter((r) => r.status === "fulfilled");
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(29);
    expect(failed.every((r) => isExclusionViolation(r.reason))).toBe(true);
  });

  it("allows back-to-back bookings", async () => {
    await book(ctx, hour(8), hour(9));
    await expect(book(ctx, hour(9), hour(10))).resolves.toBeTruthy();
  });

  it("rejects a partial overlap", async () => {
    await book(ctx, hour(12), hour(13));
    await expect(book(ctx, hour(12, 30), hour(13, 30))).rejects.toSatisfy(isExclusionViolation);
  });

  it("frees the slot when the booking is cancelled", async () => {
    const first = await book(ctx, hour(14), hour(15));
    await prisma.booking.update({ where: { id: first.id }, data: { status: "CANCELLED" } });
    await expect(book(ctx, hour(14), hour(15))).resolves.toBeTruthy();
  });

  it("rejects un-cancelling into an occupied slot", async () => {
    const first = await book(ctx, hour(16), hour(17));
    await prisma.booking.update({ where: { id: first.id }, data: { status: "CANCELLED" } });
    await book(ctx, hour(16), hour(17));
    await expect(
      prisma.booking.update({ where: { id: first.id }, data: { status: "CONFIRMED" } }),
    ).rejects.toSatisfy(isExclusionViolation);
  });

  it("keeps the buffer between bookings", async () => {
    await book(ctx, hour(18), hour(19), { bufferMinutes: 15 });
    await expect(book(ctx, hour(19), hour(20))).rejects.toSatisfy(isExclusionViolation);
    await expect(book(ctx, hour(19, 15), hour(20))).resolves.toBeTruthy();
  });

  it("allows the same time on different courts", async () => {
    const other = await createCourt(ctx.tenantId);
    await book(ctx, hour(21), hour(22));
    await expect(book({ ...ctx, courtId: other.id }, hour(21), hour(22))).resolves.toBeTruthy();
  });

  it("rejects an end before the start", async () => {
    await expect(book(ctx, hour(23), hour(22))).rejects.toThrow();
  });

  it("rejects a court from another tenant", async () => {
    const other = await createTenant();
    const foreignCourt = await createCourt(other.id);
    await expect(book({ ...ctx, courtId: foreignCourt.id }, hour(1), hour(2))).rejects.toThrow();
  });
});

describe("court block constraint", () => {
  it("rejects overlapping blocks and allows adjacent ones", async () => {
    const data = (s: Date, e: Date) => ({
      tenantId: ctx.tenantId,
      courtId: ctx.courtId,
      startAt: s,
      endAt: e,
      reason: "MAINTENANCE" as const,
    });
    await prisma.courtBlock.create({ data: data(hour(3), hour(5)) });
    await expect(prisma.courtBlock.create({ data: data(hour(4), hour(6)) })).rejects.toSatisfy(isExclusionViolation);
    await expect(prisma.courtBlock.create({ data: data(hour(5), hour(6)) })).resolves.toBeTruthy();
  });
});

describe("data constraints", () => {
  it("rejects malformed phone numbers and uppercase emails", async () => {
    const tenant = await createTenant();
    await expect(
      prisma.customer.create({ data: { tenantId: tenant.id, name: "x", phone: "1", phoneNormalized: "123" } }),
    ).rejects.toThrow();
    await expect(
      prisma.user.create({ data: { tenantId: tenant.id, name: "x", email: "A@B.COM" } }),
    ).rejects.toThrow();
  });

  it("rejects a tenant-less user unless platform admin", async () => {
    await expect(prisma.user.create({ data: { name: "x", email: `${Date.now()}@x.com` } })).rejects.toThrow();
  });

  it("rejects duplicate customer phone in the same tenant only", async () => {
    const a = await createTenant();
    const b = await createTenant();
    const phone = "+5568999990000";
    const make = (tenantId: string) =>
      prisma.customer.create({ data: { tenantId, name: "x", phone, phoneNormalized: phone } });
    await make(a.id);
    await expect(make(a.id)).rejects.toThrow();
    await expect(make(b.id)).resolves.toBeTruthy();
  });
});
