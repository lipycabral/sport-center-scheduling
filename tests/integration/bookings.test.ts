import { describe, expect, it } from "vitest";
import { GET as availabilityRoute } from "@/app/api/v1/availability/route";
import { POST as cancelRoute } from "@/app/api/v1/bookings/[id]/cancel/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/v1/bookings/route";
import { prisma } from "@/lib/prisma";
import { cancelBooking, completeFinishedBookings, createBooking, getBooking, listBookings, setBookingStatus, updateBooking } from "@/modules/bookings/service";
import { createBlock, createCourt, updateCourt } from "@/modules/courts/service";
import { syncSystemRoles } from "@/modules/tenants/provision";
import { localToUtc } from "@/shared/utils/time";
import { bookingData, createCustomer } from "../support/factories";
import { apiRequest, staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const D = "2031-03-12";
const courtInput = (over: Record<string, unknown> = {}) => ({
  name: "Quadra 01", sportType: "futsal", hourlyPrice: "100", capacity: "", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE", ...over,
});

async function setup(role: "SUPER_ADMIN" | "MANAGER" | "ATTENDANT" = "SUPER_ADMIN", courtOver: Record<string, unknown> = {}) {
  const s = await staffSession(role);
  const owner = await staffSession("SUPER_ADMIN", s.provisioned);
  const court = await createCourt(owner.write("courts.create"), courtInput(courtOver));
  const w = (...codes: Parameters<typeof s.write>) => s.write(...codes);
  return { s, owner, court, w, tenantId: s.tenant.id };
}
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
const input = (courtId: string, local: string, extra: Record<string, unknown> = {}) => ({
  courtId, startAt: at(local).toISOString(), durationMinutes: 60, customer: { name: "João Silva", phone: phone() }, ...extra,
});

describe("createBooking", () => {
  it("creates a confirmed booking with computed price, customer, event and audit", async () => {
    const { w, court, s } = await setup();
    const b = await createBooking(w("bookings.create"), input(court.id, `${D}T09:00`));
    expect(b).toMatchObject({ status: "CONFIRMED", source: "ADMIN", bufferMinutes: 0 });
    expect(b.totalAmount.toString()).toBe("100");
    expect(b.publicToken).toMatch(/^[0-9a-f]{32}$/);
    const full = await getBooking(w("bookings.view"), b.id);
    expect(full.events.map((e) => e.type)).toEqual(["CREATED"]);
    expect(full.customer.phoneNormalized).toMatch(/^\+5568/);
    expect(await prisma.auditLog.count({ where: { tenantId: s.tenant.id, action: "booking.created", entityId: b.id } })).toBe(1);

    const ninety = await createBooking(w("bookings.create"), { ...input(court.id, `${D}T11:00`), durationMinutes: 90 });
    expect(ninety.totalAmount.toString()).toBe("150");
    const custom = await createBooking(w("bookings.create"), { ...input(court.id, `${D}T14:00`), totalAmount: "80,50" });
    expect(custom.totalAmount.toString()).toBe("80.5");
  });

  it("reuses a customer by normalised phone and keeps the stored name", async () => {
    const { w, court } = await setup();
    const p = phone();
    const first = await createBooking(w("bookings.create"), input(court.id, `${D}T09:00`, { customer: { name: "Maria", phone: p } }));
    const second = await createBooking(w("bookings.create"), input(court.id, `${D}T10:00`, { customer: { name: "Outro Nome", phone: p.replace(/\D/g, "") } }));
    expect(second.customerId).toBe(first.customerId);
  });

  it("accepts an existing customer id and refuses one from another tenant", async () => {
    const { w, court, tenantId } = await setup();
    const mine = await createCustomer(tenantId);
    const other = await setup();
    const foreign = await createCustomer(other.tenantId);
    const base = { courtId: court.id, startAt: at(`${D}T09:00`).toISOString(), durationMinutes: 60 };
    await expect(createBooking(w("bookings.create"), { ...base, customerId: mine.id })).resolves.toBeTruthy();
    await expect(createBooking(w("bookings.create"), { ...base, startAt: at(`${D}T10:00`).toISOString(), customerId: foreign.id })).rejects.toMatchObject({ status: 404 });
  });

  it("validates hours, duration, customer data and court ownership", async () => {
    const { w, court, owner } = await setup();
    const ctx = w("bookings.create");
    for (const bad of [
      input(court.id, `${D}T07:00`),
      input(court.id, `${D}T21:30`),
      { ...input(court.id, `${D}T09:00`), durationMinutes: 30 },
      { ...input(court.id, `${D}T09:00`), durationMinutes: 180 },
      input(court.id, `${D}T09:00`, { customer: { name: "X Y", phone: "123" } }),
      { courtId: court.id, startAt: at(`${D}T09:00`).toISOString(), durationMinutes: 60 },
    ]) {
      await expect(createBooking(ctx, bad)).rejects.toMatchObject({ status: 422 });
    }
    const otherTenant = await setup();
    await expect(createBooking(ctx, input(otherTenant.court.id, `${D}T09:00`))).rejects.toMatchObject({ status: 404 });
    await updateCourt(owner.write("courts.update"), court.id, { status: "INACTIVE" });
    await expect(createBooking(ctx, input(court.id, `${D}T09:00`))).rejects.toMatchObject({ status: 422 });
  });

  it("rejects overlaps, respects the buffer and allows adjacent bookings", async () => {
    const { w, court } = await setup("SUPER_ADMIN", { bufferMinutes: 15 });
    const ctx = w("bookings.create");
    await createBooking(ctx, input(court.id, `${D}T09:00`));
    await expect(createBooking(ctx, input(court.id, `${D}T09:00`))).rejects.toMatchObject({ status: 409 });
    await expect(createBooking(ctx, input(court.id, `${D}T09:30`))).rejects.toMatchObject({ status: 409 });
    await expect(createBooking(ctx, input(court.id, `${D}T10:00`))).rejects.toMatchObject({ status: 409 });
    await expect(createBooking(ctx, input(court.id, `${D}T10:15`))).resolves.toBeTruthy();
  });

  it("refuses blocked periods", async () => {
    const { w, court } = await setup();
    await createBlock(w("blocks.manage"), court.id, { startAt: at(`${D}T09:00`), endAt: at(`${D}T11:00`), reason: "MAINTENANCE" });
    await expect(createBooking(w("bookings.create"), input(court.id, `${D}T10:00`))).rejects.toMatchObject({ status: 409 });
    await expect(createBooking(w("bookings.create"), input(court.id, `${D}T11:00`))).resolves.toBeTruthy();
  });

  it("only lets people with bookings.backdate book in the past and ignores advance rules otherwise", async () => {
    const attendant = await setup("ATTENDANT");
    const now = new Date("2031-03-12T14:00:00Z");
    await expect(createBooking(attendant.w("bookings.create"), input(attendant.court.id, `${D}T08:00`), now)).rejects.toMatchObject({ status: 403 });
    await expect(createBooking(attendant.w("bookings.create"), input(attendant.court.id, `${D}T10:30`), now)).resolves.toBeTruthy();

    const manager = await setup("MANAGER");
    await expect(createBooking(manager.w("bookings.create"), input(manager.court.id, `${D}T08:00`), now)).resolves.toBeTruthy();
  });

  it("lets exactly one of 50 simultaneous requests win and answers 409 to the rest", async () => {
    const { w, court, tenantId } = await setup();
    const ctx = w("bookings.create");
    const results = await Promise.allSettled(Array.from({ length: 50 }, () => createBooking(ctx, input(court.id, `${D}T16:00`))));
    const won = results.filter((r) => r.status === "fulfilled");
    const lost = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(49);
    expect(lost.every((r) => r.reason.status === 409)).toBe(true);
    expect(await prisma.booking.count({ where: { tenantId, courtId: court.id } })).toBe(1);
  });
});

describe("cancelBooking", () => {
  it("requires a reason, frees the slot and records history", async () => {
    const { w, court } = await setup();
    const b = await createBooking(w("bookings.create"), input(court.id, `${D}T09:00`));
    await expect(cancelBooking(w("bookings.cancel"), b.id, {})).rejects.toMatchObject({ status: 422 });
    const cancelled = await cancelBooking(w("bookings.cancel"), b.id, { reason: "Cliente desistiu" });
    expect(cancelled).toMatchObject({ status: "CANCELLED", cancellationReason: "Cliente desistiu", cancelledLate: false });
    expect(cancelled.events.map((e) => e.type)).toEqual(["CREATED", "CANCELLED"]);
    await expect(createBooking(w("bookings.create"), input(court.id, `${D}T09:00`))).resolves.toBeTruthy();
    await expect(cancelBooking(w("bookings.cancel"), b.id, { reason: "de novo" })).rejects.toMatchObject({ status: 409 });
  });

  it("marks late cancellations and requires bookings.cancel_late for them", async () => {
    const attendant = await setup("ATTENDANT");
    await prisma.tenantSettings.updateMany({ where: { tenantId: attendant.tenantId }, data: { cancellationNoticeHours: 24 } });
    const manager = await staffSession("MANAGER", attendant.s.provisioned);
    const now = new Date("2031-03-12T10:00:00Z");

    const soon = await createBooking(attendant.w("bookings.create"), input(attendant.court.id, `${D}T09:00`), new Date("2031-03-12T00:00:00Z"));
    await expect(cancelBooking(attendant.w("bookings.cancel"), soon.id, { reason: "fora do prazo" }, now)).rejects.toMatchObject({ status: 403 });
    expect((await cancelBooking(manager.write("bookings.cancel"), soon.id, { reason: "fora do prazo" }, now)).cancelledLate).toBe(true);

    const far = await createBooking(attendant.w("bookings.create"), input(attendant.court.id, `${D}T12:00`), new Date("2031-03-01T00:00:00Z"));
    expect((await cancelBooking(attendant.w("bookings.cancel"), far.id, { reason: "avisou cedo" }, new Date("2031-03-10T00:00:00Z"))).cancelledLate).toBe(false);
  });
});

describe("status and updates", () => {
  const past = async (tenantId: string, courtId: string, h = 9) => {
    const customer = await createCustomer(tenantId);
    return prisma.booking.create({ data: bookingData({ tenantId, courtId, customerId: customer.id }, new Date(Date.now() - (h + 1) * 3_600_000), new Date(Date.now() - h * 3_600_000)) });
  };

  it("completes or marks no show only after the start and never for cancelled bookings", async () => {
    const { w, court, tenantId } = await setup();
    const future = await createBooking(w("bookings.create"), input(court.id, `${D}T09:00`));
    await expect(setBookingStatus(w("bookings.update"), future.id, { status: "COMPLETED" })).rejects.toMatchObject({ status: 409 });

    const old = await past(tenantId, court.id);
    expect((await setBookingStatus(w("bookings.update"), old.id, { status: "NO_SHOW" })).status).toBe("NO_SHOW");
    expect((await setBookingStatus(w("bookings.update"), old.id, { status: "COMPLETED" })).status).toBe("COMPLETED");
    await expect(setBookingStatus(w("bookings.update"), old.id, { status: "CONFIRMED" })).rejects.toMatchObject({ status: 422 });

    const gone = await past(tenantId, court.id, 20);
    await prisma.booking.update({ where: { id: gone.id }, data: { status: "CANCELLED" } });
    await expect(setBookingStatus(w("bookings.update"), gone.id, { status: "COMPLETED" })).rejects.toMatchObject({ status: 409 });
  });

  it("moves a booking, revalidating availability and keeping the original on failure", async () => {
    const { w, court } = await setup();
    const a = await createBooking(w("bookings.create"), input(court.id, `${D}T09:00`));
    await createBooking(w("bookings.create"), input(court.id, `${D}T11:00`));

    const moved = await updateBooking(w("bookings.update"), a.id, { startAt: at(`${D}T13:00`).toISOString() });
    expect(moved.startAt.toISOString()).toBe(at(`${D}T13:00`).toISOString());
    await expect(updateBooking(w("bookings.update"), a.id, { startAt: at(`${D}T11:30`).toISOString() })).rejects.toMatchObject({ status: 409 });
    await expect(updateBooking(w("bookings.update"), a.id, { startAt: at(`${D}T06:00`).toISOString() })).rejects.toMatchObject({ status: 422 });
    expect((await getBooking(w("bookings.view"), a.id)).startAt.toISOString()).toBe(at(`${D}T13:00`).toISOString());
    expect((await getBooking(w("bookings.view"), a.id)).events.map((e) => e.type)).toEqual(["CREATED", "UPDATED"]);
  });

  it("keeps the amount on pure edits, recomputes on duration or court change unless overridden", async () => {
    const { w, court, owner } = await setup();
    const other = await createCourt(owner.write("courts.create"), courtInput({ name: "Cara", hourlyPrice: "200" }));
    const b = await createBooking(w("bookings.create"), { ...input(court.id, `${D}T09:00`), totalAmount: "70" });
    expect((await updateBooking(w("bookings.update"), b.id, { notes: "traz bola" })).totalAmount.toString()).toBe("70");
    expect((await updateBooking(w("bookings.update"), b.id, { durationMinutes: 120 })).totalAmount.toString()).toBe("200");
    expect((await updateBooking(w("bookings.update"), b.id, { courtId: other.id })).totalAmount.toString()).toBe("400");
    expect((await updateBooking(w("bookings.update"), b.id, { durationMinutes: 60, totalAmount: "55" })).totalAmount.toString()).toBe("55");
  });

  it("edits only confirmed bookings and only inside the tenant", async () => {
    const { w, court } = await setup();
    const b = await createBooking(w("bookings.create"), input(court.id, `${D}T09:00`));
    await cancelBooking(w("bookings.cancel"), b.id, { reason: "motivo" });
    await expect(updateBooking(w("bookings.update"), b.id, { notes: "x" })).rejects.toMatchObject({ status: 409 });
    const other = await setup();
    await expect(updateBooking(other.w("bookings.update"), b.id, { notes: "x" })).rejects.toMatchObject({ status: 404 });
    await expect(getBooking(other.w("bookings.view"), b.id)).rejects.toMatchObject({ status: 404 });
  });

  it("records exactly one status change when many requests race for the same booking", async () => {
    const { w, court, tenantId } = await setup();
    const old = await past(tenantId, court.id);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => setBookingStatus(w("bookings.update"), old.id, { status: "NO_SHOW" })));
    expect(results.filter((r) => r.status === "rejected")).toSatisfy((rejected: PromiseRejectedResult[]) => rejected.every((r) => r.reason.status === 409));
    expect(await prisma.bookingEvent.count({ where: { bookingId: old.id, type: "STATUS_CHANGED" } })).toBe(1);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("NO_SHOW");
  });

  it("job completes only finished confirmed bookings", async () => {
    const { w, court, tenantId } = await setup();
    const old = await past(tenantId, court.id, 5);
    const future = await createBooking(w("bookings.create"), input(court.id, `${D}T09:00`));
    const result = await completeFinishedBookings();
    expect(result.completed).toBeGreaterThanOrEqual(1);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("COMPLETED");
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: future.id } })).status).toBe("CONFIRMED");
    expect(await prisma.bookingEvent.count({ where: { bookingId: old.id, type: "STATUS_CHANGED" } })).toBe(1);
  });
});

describe("listBookings", () => {
  it("filters by status, court, local date range, name and phone, with pagination", async () => {
    const { w, court, owner } = await setup();
    const second = await createCourt(owner.write("courts.create"), courtInput({ name: "Segunda" }));
    const p = phone();
    await createBooking(w("bookings.create"), input(court.id, `${D}T09:00`, { customer: { name: "Ana Paula", phone: p } }));
    await createBooking(w("bookings.create"), input(court.id, `${D}T10:00`, { customer: { name: "Bruno Lima", phone: phone() } }));
    const c = await createBooking(w("bookings.create"), input(second.id, `2031-03-13T21:00`, { customer: { name: "Carla Dias", phone: phone() } }));
    await cancelBooking(w("bookings.cancel"), c.id, { reason: "teste" });
    const ctx = w("bookings.view");

    expect((await listBookings(ctx, {})).total).toBe(3);
    expect((await listBookings(ctx, { status: "CANCELLED" })).items.map((i) => i.customer.name)).toEqual(["Carla Dias"]);
    expect((await listBookings(ctx, { courtId: court.id })).total).toBe(2);
    expect((await listBookings(ctx, { q: "bruno" })).total).toBe(1);
    expect((await listBookings(ctx, { q: p.replace(/\D/g, "").slice(-8) })).items[0].customer.name).toBe("Ana Paula");
    expect((await listBookings(ctx, { from: D, to: D })).total).toBe(2);
    expect((await listBookings(ctx, { from: "2031-03-13", to: "2031-03-13" })).total).toBe(1);
    const page = await listBookings(ctx, { pageSize: 2, page: 2 });
    expect(page).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(page.items).toHaveLength(1);
    await expect(listBookings(ctx, { pageSize: 1000 })).rejects.toMatchObject({ status: 422 });
  });

  it("never lists bookings of another tenant", async () => {
    const a = await setup();
    const b = await setup();
    await createBooking(b.w("bookings.create"), input(b.court.id, `${D}T09:00`));
    expect((await listBookings(a.w("bookings.view"), {})).total).toBe(0);
  });
});

describe("bookings REST", () => {
  it("lets an attendant create, list and cancel, and exposes availability with booked slots", async () => {
    const { s, court } = await setup("ATTENDANT");
    const created = await createRoute(apiRequest("/api/v1/bookings", "POST", s.cookie, input(court.id, `${D}T09:00`)), undefined);
    expect(created.status).toBe(201);
    const id = (await created.json()).data.id;
    expect((await createRoute(apiRequest("/api/v1/bookings", "POST", s.cookie, input(court.id, `${D}T09:00`)), undefined)).status).toBe(409);

    const list = await (await listRoute(apiRequest("/api/v1/bookings?status=CONFIRMED", "GET", s.cookie), undefined)).json();
    expect(list.meta.total).toBe(1);
    expect(list.data[0].publicToken).toBeUndefined();

    const slots = await (await availabilityRoute(apiRequest(`/api/v1/availability?date=${D}`, "GET", s.cookie), undefined)).json();
    const nine = slots.data[0].slots.find((x: { startAt: string }) => x.startAt === at(`${D}T09:00`).toISOString());
    expect(nine.status).toBe("BOOKED");
    expect((await availabilityRoute(apiRequest("/api/v1/availability?date=banana", "GET", s.cookie), undefined)).status).toBe(400);

    const cancel = await cancelRoute(apiRequest(`/api/v1/bookings/${id}/cancel`, "POST", s.cookie, { reason: "pedido do cliente" }), { params: Promise.resolve({ id }) });
    expect(cancel.status).toBe(200);
  });

  it("refuses anonymous, cross-origin and read-only writes", async () => {
    const { s, court } = await setup();
    expect((await createRoute(apiRequest("/api/v1/bookings", "POST", "", input(court.id, `${D}T09:00`)), undefined)).status).toBe(401);
    expect((await createRoute(apiRequest("/api/v1/bookings", "POST", s.cookie, input(court.id, `${D}T09:00`), { origin: "https://evil.example" }), undefined)).status).toBe(403);
    await prisma.tenantSubscription.update({ where: { tenantId: s.tenant.id }, data: { trialEndsAt: new Date(Date.now() - 30 * 86_400_000) } });
    const fresh = await staffSession("SUPER_ADMIN", s.provisioned);
    const res = await createRoute(apiRequest("/api/v1/bookings", "POST", fresh.cookie, input(court.id, `${D}T09:00`)), undefined);
    expect((await res.json()).error.code).toBe("SUBSCRIPTION_READ_ONLY");
  });
});

describe("syncSystemRoles", () => {
  it("adds permissions introduced after a tenant was provisioned", async () => {
    const { s } = await setup("MANAGER");
    const role = await prisma.role.findFirstOrThrow({ where: { tenantId: s.tenant.id, systemKey: "MANAGER" } });
    const perm = await prisma.permission.findUniqueOrThrow({ where: { code: "bookings.cancel_late" } });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: perm.id } });
    await syncSystemRoles();
    expect(await prisma.rolePermission.count({ where: { roleId: role.id, permissionId: perm.id } })).toBe(1);
  });
});
