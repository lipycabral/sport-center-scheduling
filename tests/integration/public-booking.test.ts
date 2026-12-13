import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { POST as cancelRoute } from "@/app/api/v1/public/bookings/[token]/cancel/route";
import { GET as getRoute } from "@/app/api/v1/public/bookings/[token]/route";
import { POST as createRoute } from "@/app/api/v1/public/bookings/route";
import { GET as infoRoute } from "@/app/api/v1/public/info/route";
import { GET as slotsRoute } from "@/app/api/v1/public/slots/route";
import { prisma } from "@/lib/prisma";
import { createBooking } from "@/modules/bookings/service";
import { createBlock, createCourt } from "@/modules/courts/service";
import { cancelPublicBooking, cancelPublicBookingByToken, createPublicBooking, getPublicBooking, getPublicBookingByToken, getPublicInfo, getPublicSlots } from "@/modules/public-booking/service";
import { localToUtc } from "@/shared/utils/time";
import { freshIp, staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const D = "2031-04-14";
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;

async function setup(settings: Record<string, unknown> = {}) {
  const s = await staffSession("SUPER_ADMIN");
  const host = `${randomUUID().slice(0, 8)}.example.com`;
  await prisma.tenantDomain.create({ data: { tenantId: s.tenant.id, domain: host, status: "ACTIVE", verifiedAt: new Date() } });
  await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { maxAdvanceDays: 5000, minAdvanceMinutes: 0, ...settings } });
  const court = await createCourt(s.write("courts.create"), { name: "Quadra 1", sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 60, bufferMinutes: 0, status: "ACTIVE" });
  return { s, host, court };
}
const body = (courtId: string, local: string, over: Record<string, unknown> = {}) => ({ courtId, startAt: at(local).toISOString(), customer: { name: "Maria Souza", phone: phone() }, ...over });

describe("public booking", () => {
  it("shows only public data for the tenant of the host", async () => {
    const { host, court } = await setup();
    const info = await getPublicInfo(host);
    expect(info.courts.map((c) => c.id)).toEqual([court.id]);
    expect(JSON.stringify(info)).not.toMatch(/passwordHash|tenantId/);
    await expect(getPublicInfo("unknown.example.com")).rejects.toMatchObject({ status: 404 });
  });

  it("lists slots with only AVAILABLE or UNAVAILABLE and applies public advance rules", async () => {
    const { host, court } = await setup({ minAdvanceMinutes: 120 });
    const now = at(`${D}T09:00`);
    const { slots } = await getPublicSlots(host, court.id, D, now);
    const byHour = Object.fromEntries(slots.map((s) => [s.startAt.toISOString(), s.status]));
    expect(byHour[at(`${D}T10:00`).toISOString()]).toBe("UNAVAILABLE");
    expect(byHour[at(`${D}T11:00`).toISOString()]).toBe("AVAILABLE");
    expect(new Set(slots.map((s) => s.status))).toEqual(new Set(["AVAILABLE", "UNAVAILABLE"]));
  });

  it("creates a booking on a grid slot with the court price and returns a private token", async () => {
    const { host, court, s } = await setup();
    const { token } = await createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`));
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    const row = await prisma.booking.findUniqueOrThrow({ where: { publicToken: token }, include: { events: true } });
    expect(row).toMatchObject({ tenantId: s.tenant.id, source: "PUBLIC", status: "CONFIRMED", createdById: null });
    expect(row.totalAmount.toString()).toBe("100");
    expect(row.events.map((e) => e.type)).toEqual(["CREATED"]);
    const view = await getPublicBooking(host, token);
    expect(view).toMatchObject({ court: "Quadra 1", customerName: "Maria Souza", status: "CONFIRMED" });
    expect(JSON.stringify(view)).not.toMatch(/phone":"\+55/);
  });

  it("refuses off-grid, past, blocked, taken and out-of-hours slots", async () => {
    const { host, court, s } = await setup();
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T09:30`))).rejects.toMatchObject({ status: 422 });
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T23:00`))).rejects.toMatchObject({ status: 422 });
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`), at(`${D}T09:30`))).rejects.toMatchObject({ status: 409 });
    await createBlock(s.write("blocks.manage"), court.id, { startAt: at(`${D}T10:00`), endAt: at(`${D}T11:00`), reason: "MAINTENANCE" });
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T10:00`))).rejects.toMatchObject({ status: 409 });
    await createPublicBooking(host, freshIp(), body(court.id, `${D}T12:00`));
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T12:00`))).rejects.toMatchObject({ status: 409 });
  });

  it("validates the customer and refuses courts of other tenants", async () => {
    const { host, court } = await setup();
    const other = await setup();
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`, { customer: { name: "Ana Lima", phone: "12345" } }))).rejects.toMatchObject({ status: 422 });
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`, { customer: { name: "A", phone: phone() } }))).rejects.toMatchObject({ status: 422 });
    await expect(createPublicBooking(host, freshIp(), body(other.court.id, `${D}T09:00`))).rejects.toMatchObject({ status: 404 });
  });

  it("caps active future bookings per phone and ignores cancelled ones", async () => {
    const { host, court } = await setup({ maxActiveBookingsPerPhone: 2 });
    const customer = { name: "Joana Reis", phone: phone() };
    const first = await createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`, { customer }));
    await createPublicBooking(host, freshIp(), body(court.id, `${D}T10:00`, { customer }));
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T11:00`, { customer }))).rejects.toMatchObject({ status: 409 });
    await cancelPublicBooking(host, freshIp(), first.token, at(`${D}T00:00`));
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T11:00`, { customer }))).resolves.toBeTruthy();
  });

  it("holds the cap under simultaneous requests from the same phone", async () => {
    const { host, court } = await setup({ maxActiveBookingsPerPhone: 3 });
    const customer = { name: "Joana Reis", phone: phone() };
    const hours = ["08", "09", "10", "11", "12", "13", "14", "15"];
    const results = await Promise.allSettled(hours.map((h) => createPublicBooking(host, freshIp(), body(court.id, `${D}T${h}:00`, { customer }))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  });

  it("lets exactly one of 30 simultaneous visitors take the same slot", async () => {
    const { host, court } = await setup();
    const results = await Promise.allSettled(Array.from({ length: 30 }, () => createPublicBooking(host, freshIp(), body(court.id, `${D}T16:00`))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const lost = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(lost.every((r) => r.reason.status === 409)).toBe(true);
  });

  it("rate limits by ip", async () => {
    const { host, court } = await setup({ maxActiveBookingsPerPhone: 50 });
    const ip = freshIp();
    const hours = Array.from({ length: 21 }, (_, i) => `${String(i).padStart(2, "0")}`);
    let limited = 0;
    for (const h of hours) {
      await createPublicBooking(host, ip, body(court.id, `${D}T${h}:00`)).catch((e) => { if (e.status === 429) limited++; });
    }
    expect(limited).toBeGreaterThanOrEqual(1);
  });

  it("respects the cancellation notice and lets the customer cancel in time", async () => {
    const { host, court } = await setup({ cancellationNoticeHours: 24 });
    const { token } = await createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`));
    const late = at("2031-04-13T12:00");
    expect((await getPublicBooking(host, token, late)).canCancel).toBe(false);
    await expect(cancelPublicBooking(host, freshIp(), token, late)).rejects.toMatchObject({ status: 403 });

    const early = at("2031-04-10T12:00");
    expect((await getPublicBooking(host, token, early)).canCancel).toBe(true);
    const cancelled = await cancelPublicBooking(host, freshIp(), token, early);
    expect(cancelled).toMatchObject({ status: "CANCELLED", canCancel: false });
    const row = await prisma.booking.findUniqueOrThrow({ where: { publicToken: token }, include: { events: { orderBy: { createdAt: "asc" } } } });
    expect(row).toMatchObject({ cancelledLate: false, cancellationReason: "Cancelled by customer" });
    expect(row.events.map((e) => e.type)).toEqual(["CREATED", "CANCELLED"]);
    await expect(cancelPublicBooking(host, freshIp(), token, early)).rejects.toMatchObject({ status: 409 });
  });

  it("never exposes a booking through another tenant's host or a malformed token", async () => {
    const a = await setup();
    const b = await setup();
    const { token } = await createPublicBooking(a.host, freshIp(), body(a.court.id, `${D}T09:00`));
    await expect(getPublicBooking(b.host, token)).rejects.toMatchObject({ status: 404 });
    await expect(getPublicBooking(a.host, "not-a-token")).rejects.toMatchObject({ status: 404 });
    await expect(cancelPublicBooking(b.host, freshIp(), token)).rejects.toMatchObject({ status: 404 });
  });

  it("resolves the tenant from the token alone, with the same guards", async () => {
    const { host, court, s } = await setup({ cancellationNoticeHours: 1 });
    const { token } = await createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`));
    expect((await getPublicBookingByToken(token)).customerName).toBe("Maria Souza");
    await expect(getPublicBookingByToken("0".repeat(32))).rejects.toMatchObject({ status: 404 });
    expect((await cancelPublicBookingByToken(freshIp(), token, at("2031-04-01T00:00"))).status).toBe("CANCELLED");
    await prisma.tenantSubscription.update({ where: { tenantId: s.tenant.id }, data: { status: "SUSPENDED" } });
    await expect(getPublicBookingByToken(token)).rejects.toMatchObject({ status: 403 });
  });

  it("is unavailable once the subscription is read-only", async () => {
    const { host, court, s } = await setup();
    await prisma.tenantSubscription.update({ where: { tenantId: s.tenant.id }, data: { status: "SUSPENDED" } });
    await expect(getPublicInfo(host)).rejects.toMatchObject({ status: 403 });
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`))).rejects.toMatchObject({ status: 403 });
  });

  it("frees slots held by admin bookings consistently with the admin side", async () => {
    const { host, court, s } = await setup();
    await createBooking(s.write("bookings.create"), { courtId: court.id, startAt: at(`${D}T09:00`).toISOString(), durationMinutes: 60, customer: { name: "Pedro Alves", phone: phone() } });
    await expect(createPublicBooking(host, freshIp(), body(court.id, `${D}T09:00`))).rejects.toMatchObject({ status: 409 });
  });
});

describe("public REST", () => {
  const req = (host: string, path: string, method = "GET", payload?: unknown, headers: Record<string, string> = {}) =>
    new Request(`http://${host}${path}`, { method, headers: { host, "x-forwarded-for": freshIp(), ...(payload ? { "content-type": "application/json" } : {}), ...headers }, body: payload ? JSON.stringify(payload) : undefined });

  it("serves info and slots, books, reads and cancels through the host", async () => {
    const { host, court } = await setup();
    expect((await (await infoRoute(req(host, "/api/v1/public/info"), undefined)).json()).data.courts).toHaveLength(1);
    const slots = await (await slotsRoute(req(host, `/api/v1/public/slots?courtId=${court.id}&date=${D}`), undefined)).json();
    expect(slots.data.slots.length).toBeGreaterThan(0);
    expect((await slotsRoute(req(host, `/api/v1/public/slots?courtId=${court.id}&date=nope`), undefined)).status).toBe(400);

    const created = await createRoute(req(host, "/api/v1/public/bookings", "POST", body(court.id, `${D}T09:00`)), undefined);
    expect(created.status).toBe(201);
    const { token } = (await created.json()).data;
    const ctx = { params: Promise.resolve({ token }) };
    expect((await (await getRoute(req(host, `/api/v1/public/bookings/${token}`), ctx)).json()).data.status).toBe("CONFIRMED");
    expect((await cancelRoute(req(host, `/api/v1/public/bookings/${token}/cancel`, "POST"), ctx)).status).toBe(200);
  });

  it("refuses cross-origin posts", async () => {
    const { host, court } = await setup();
    const res = await createRoute(req(host, "/api/v1/public/bookings", "POST", body(court.id, `${D}T09:00`), { origin: "https://evil.example" }), undefined);
    expect(res.status).toBe(403);
  });
});
