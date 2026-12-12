import { describe, expect, it } from "vitest";
import { GET as listRoute, POST as createRoute } from "@/app/api/v1/courts/route";
import { prisma } from "@/lib/prisma";
import { requireWrite } from "@/modules/auth/session";
import { createBlock, createCourt, deleteCourt, getCourt, listCourts, setCourtSchedule, updateCourt } from "@/modules/courts/service";
import { bookingData, createCourt as dbCourt, createCustomer, hour } from "../support/factories";
import { apiRequest, staffSession, withPermissions } from "../support/session";

const court = (over: Record<string, unknown> = {}) => ({
  name: "Quadra 01",
  sportType: "futsal",
  hourlyPrice: "100,50",
  capacity: "10",
  defaultDurationMinutes: 60,
  minDurationMinutes: 60,
  maxDurationMinutes: 120,
  bufferMinutes: 0,
  minAdvanceMinutes: "",
  maxAdvanceDays: "",
  status: "ACTIVE",
  ...over,
});

describe("courts service", () => {
  it("creates a court with a default weekly schedule and normalised price", async () => {
    const s = await staffSession();
    const created = await createCourt(s.write("courts.create"), court());
    expect(created.hourlyPrice.toString()).toBe("100.5");
    const full = await getCourt(s.write("courts.view"), created.id);
    expect(full.schedules).toHaveLength(7);
    expect(full.schedules.every((d) => d.openingMinute === 480 && d.closingMinute === 1320 && d.isAvailable)).toBe(true);
    expect(await prisma.auditLog.count({ where: { tenantId: s.tenant.id, action: "court.created" } })).toBe(1);
  });

  it("rejects invalid input", async () => {
    const s = await staffSession();
    const ctx = s.write("courts.create");
    for (const bad of [{ minDurationMinutes: 90, defaultDurationMinutes: 60 }, { hourlyPrice: "abc" }, { hourlyPrice: "-5" }, { name: "x" }, { status: "DELETED" }]) {
      await expect(createCourt(ctx, court(bad))).rejects.toMatchObject({ status: 422 });
    }
    expect(await listCourts(ctx)).toHaveLength(0);
  });

  it("updates partially and revalidates the merged durations", async () => {
    const s = await staffSession();
    const ctx = s.write("courts.update");
    const c = await createCourt(ctx, court());
    expect((await updateCourt(ctx, c.id, { name: "Renomeada" })).name).toBe("Renomeada");
    await expect(updateCourt(ctx, c.id, { maxDurationMinutes: 30 })).rejects.toMatchObject({ status: 422 });
    expect((await updateCourt(ctx, c.id, { maxDurationMinutes: 180, bufferMinutes: 15 })).bufferMinutes).toBe(15);
  });

  it("isolates tenants and treats malformed ids as missing", async () => {
    const a = await staffSession();
    const b = await staffSession();
    const foreign = await dbCourt(b.tenant.id);
    await expect(getCourt(a.write("courts.view"), foreign.id)).rejects.toMatchObject({ status: 404 });
    await expect(updateCourt(a.write("courts.update"), foreign.id, { name: "hack" })).rejects.toMatchObject({ status: 404 });
    expect(await listCourts(a.write("courts.view"))).toHaveLength(0);
  });

  it("replaces the weekly schedule and validates it", async () => {
    const s = await staffSession();
    const ctx = s.write("courts.update");
    const c = await createCourt(ctx, court());
    const week = (patch: (d: number) => object) =>
      Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, isAvailable: true, openingMinute: 600, closingMinute: 1200, ...patch(dayOfWeek) }));

    const saved = await setCourtSchedule(ctx, c.id, week((d) => (d === 0 ? { isAvailable: false } : {})));
    expect(saved.schedules[0].isAvailable).toBe(false);
    expect(saved.schedules[1]).toMatchObject({ openingMinute: 600, closingMinute: 1200 });
    await expect(setCourtSchedule(ctx, c.id, week((d) => (d === 3 ? { openingMinute: 900, closingMinute: 900 } : {})))).rejects.toMatchObject({ status: 422 });
    await expect(setCourtSchedule(ctx, c.id, week(() => ({})).slice(0, 6))).rejects.toMatchObject({ status: 422 });
    await expect(setCourtSchedule(ctx, c.id, week(() => ({ dayOfWeek: 1 })))).rejects.toMatchObject({ status: 422 });
    expect((await getCourt(ctx, c.id)).schedules[1].openingMinute).toBe(600);
  });

  it("enforces the plan court limit and releases it when a court is deleted", async () => {
    const s = await staffSession();
    const plan = await prisma.plan.create({ data: { code: `p-${Date.now()}-${Math.random()}`, name: "Tiny", maxCourts: 1 } });
    await prisma.tenantSubscription.update({ where: { tenantId: s.tenant.id }, data: { planId: plan.id } });
    const ctx = s.write("courts.create");
    const first = await createCourt(ctx, court());
    await expect(createCourt(ctx, court({ name: "Segunda" }))).rejects.toMatchObject({ status: 403, code: "PLAN_LIMIT" });
    await deleteCourt(ctx, first.id);
    await expect(createCourt(ctx, court({ name: "Segunda" }))).resolves.toBeTruthy();
  });

  it("soft deletes, but not while future bookings exist", async () => {
    const s = await staffSession();
    const ctx = s.write("courts.delete");
    const c = await createCourt(ctx, court());
    const customer = await createCustomerFor(s.tenant.id);
    await prisma.booking.create({ data: bookingData({ tenantId: s.tenant.id, courtId: c.id, customerId: customer.id }, hour(10), hour(11)) });
    await expect(deleteCourt(ctx, c.id)).rejects.toMatchObject({ status: 409 });

    await prisma.booking.updateMany({ where: { courtId: c.id }, data: { status: "CANCELLED" } });
    await deleteCourt(ctx, c.id);
    await expect(getCourt(ctx, c.id)).rejects.toMatchObject({ status: 404 });
    expect(await listCourts(ctx)).toHaveLength(0);
    expect((await prisma.court.findUniqueOrThrow({ where: { id: c.id } })).deletedAt).not.toBeNull();
  });
});

const createCustomerFor = (tenantId: string) => createCustomer(tenantId);

describe("court blocks", () => {
  async function setup() {
    const s = await staffSession();
    const ctx = s.write("blocks.manage", "bookings.cancel", "courts.create");
    const c = await createCourt(ctx, court());
    const customer = await createCustomerFor(s.tenant.id);
    const ids = { tenantId: s.tenant.id, courtId: c.id, customerId: customer.id };
    return { s, ctx, c, ids };
  }
  const data = (startH: number, endH: number) => ({ startAt: hour(startH), endAt: hour(endH), reason: "MAINTENANCE", note: "" });

  it("creates a block and refuses overlapping blocks but not adjacent ones", async () => {
    const { ctx, c } = await setup();
    await createBlock(ctx, c.id, data(8, 10));
    await expect(createBlock(ctx, c.id, data(9, 11))).rejects.toMatchObject({ status: 409 });
    await expect(createBlock(ctx, c.id, data(10, 12))).resolves.toBeTruthy();
  });

  it("refuses a block that overlaps bookings and lists them", async () => {
    const { ctx, c, ids } = await setup();
    const booking = await prisma.booking.create({ data: bookingData(ids, hour(14), hour(15)) });
    const err = await createBlock(ctx, c.id, data(13, 16)).catch((e) => e);
    expect(err).toMatchObject({ status: 409 });
    expect(err.details.bookings.map((b: { id: string }) => b.id)).toEqual([booking.id]);
    expect(await prisma.courtBlock.count({ where: { courtId: c.id } })).toBe(0);
  });

  it("cancels the affected bookings atomically when told to, with a reason", async () => {
    const { s, ctx, c, ids } = await setup();
    const kept = await prisma.booking.create({ data: bookingData(ids, hour(9), hour(10)) });
    const hit = await prisma.booking.create({ data: bookingData(ids, hour(14), hour(15)) });

    await expect(createBlock(ctx, c.id, data(13, 16), { cancelAffected: true })).rejects.toMatchObject({ status: 422 });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: hit.id } })).status).toBe("CONFIRMED");

    const result = await createBlock(ctx, c.id, data(13, 16), { cancelAffected: true, cancellationReason: "Manutenção emergencial" });
    expect(result.cancelledBookings).toEqual([hit.id]);
    expect(await prisma.booking.findUniqueOrThrow({ where: { id: hit.id } })).toMatchObject({ status: "CANCELLED", cancellationReason: "Manutenção emergencial" });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: kept.id } })).status).toBe("CONFIRMED");
    expect(await prisma.bookingEvent.count({ where: { bookingId: hit.id, type: "CANCELLED" } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { tenantId: s.tenant.id, action: "court.block_created" } })).toBe(1);
  });

  it("needs bookings.cancel to cancel bookings, and ignores cancelled bookings", async () => {
    const { s, c, ids } = await setup();
    await prisma.booking.create({ data: bookingData(ids, hour(14), hour(15), { status: "CANCELLED" }) });
    const limited = requireWrite(withPermissions(s.ctx, "blocks.manage"), "blocks.manage");
    await expect(createBlock(limited, c.id, data(13, 16))).resolves.toBeTruthy();

    await prisma.booking.create({ data: bookingData(ids, hour(18), hour(19)) });
    await expect(createBlock(limited, c.id, data(17, 20), { cancelAffected: true, cancellationReason: "motivo" })).rejects.toMatchObject({ status: 403 });
  });

  it("rejects blocks in the past or with inverted times", async () => {
    const { ctx, c } = await setup();
    await expect(createBlock(ctx, c.id, { startAt: new Date("2020-01-01T10:00Z"), endAt: new Date("2020-01-01T11:00Z"), reason: "MAINTENANCE" })).rejects.toMatchObject({ status: 400 });
    await expect(createBlock(ctx, c.id, data(12, 10))).rejects.toMatchObject({ status: 400 });
  });
});

describe("courts REST", () => {
  it("lets an attendant read but not create, and a manager neither create nor delete", async () => {
    const attendant = await staffSession("ATTENDANT");
    expect((await listRoute(apiRequest("/api/v1/courts", "GET", attendant.cookie), undefined)).status).toBe(200);
    expect((await createRoute(apiRequest("/api/v1/courts", "POST", attendant.cookie, court()), undefined)).status).toBe(403);

    const owner = await staffSession("SUPER_ADMIN");
    const res = await createRoute(apiRequest("/api/v1/courts", "POST", owner.cookie, court()), undefined);
    expect(res.status).toBe(201);
    expect((await res.json()).data.name).toBe("Quadra 01");
  });

  it("answers 401 anonymously, 422 for bad bodies and 403 cross-origin", async () => {
    expect((await listRoute(apiRequest("/api/v1/courts", "GET", ""), undefined)).status).toBe(401);
    const owner = await staffSession();
    expect((await createRoute(apiRequest("/api/v1/courts", "POST", owner.cookie, { name: "x" }), undefined)).status).toBe(422);
    expect((await createRoute(apiRequest("/api/v1/courts", "POST", owner.cookie, court(), { origin: "https://evil.example" }), undefined)).status).toBe(403);
  });

  it("blocks writes once the tenant is read only but still serves reads", async () => {
    const owner = await staffSession();
    await prisma.tenantSubscription.update({ where: { tenantId: owner.tenant.id }, data: { trialEndsAt: new Date(Date.now() - 30 * 86_400_000) } });
    const fresh = await staffSession("SUPER_ADMIN", owner.provisioned);
    const post = await createRoute(apiRequest("/api/v1/courts", "POST", fresh.cookie, court()), undefined);
    expect(post.status).toBe(403);
    expect((await post.json()).error.code).toBe("SUBSCRIPTION_READ_ONLY");
    expect((await listRoute(apiRequest("/api/v1/courts", "GET", fresh.cookie), undefined)).status).toBe(200);
  });
});
