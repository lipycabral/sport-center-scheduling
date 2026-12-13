import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { cancelBooking, createBooking, listBookings, setBookingStatus, updateBooking } from "@/modules/bookings/service";
import { createCourt, updateCourt } from "@/modules/courts/service";
import { cancelPublicBooking, createPublicBooking, getPublicBooking, getPublicInfo } from "@/modules/public-booking/service";
import { localToUtc } from "@/shared/utils/time";
import { bookingData, createCustomer } from "../support/factories";
import { freshIp, staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const D = "2031-05-12";
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
const courtInput = (over: Record<string, unknown> = {}) => ({
  name: "Quadra 01", sportType: "futsal", hourlyPrice: "100", capacity: "", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE", ...over,
});

async function setup() {
  const s = await staffSession("SUPER_ADMIN");
  const court = await createCourt(s.write("courts.create"), courtInput());
  await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { maxAdvanceDays: 5000, minAdvanceMinutes: 0 } });
  const book = (local: string, extra: Record<string, unknown> = {}) =>
    createBooking(s.write("bookings.create"), { courtId: court.id, startAt: at(local).toISOString(), durationMinutes: 60, customer: { name: "João Silva", phone: phone() }, ...extra });
  return { s, court, book };
}

describe("admin booking boundaries", () => {
  it("edits notes of a past booking without revalidating the placement and persists them", async () => {
    const { s, court } = await setup();
    const attendant = await staffSession("ATTENDANT", s.provisioned);
    const customer = await createCustomer(s.tenant.id);
    const old = await prisma.booking.create({ data: bookingData({ tenantId: s.tenant.id, courtId: court.id, customerId: customer.id }, new Date(Date.now() - 7_200_000), new Date(Date.now() - 3_600_000)) });
    const updated = await updateBooking(attendant.write("bookings.update"), old.id, { notes: "paid in cash" });
    expect(updated.notes).toBe("paid in cash");
    expect(updated.startAt).toEqual(old.startAt);
  });

  it("keeps the amount when only the start moves, even if the court price changed", async () => {
    const { s, court, book } = await setup();
    const b = await book(`${D}T09:00`);
    await updateCourt(s.write("courts.update"), court.id, courtInput({ hourlyPrice: "200" }));
    const moved = await updateBooking(s.write("bookings.update"), b.id, { startAt: at(`${D}T11:00`).toISOString() });
    expect(moved.totalAmount.toString()).toBe("100");
    const longer = await updateBooking(s.write("bookings.update"), b.id, { durationMinutes: 120 });
    expect(longer.totalAmount.toString()).toBe("400");
  });

  it("treats the notice deadline as on time and the start instant as not late when notice is zero", async () => {
    const { s, book } = await setup();
    const start = at(`${D}T12:00`);
    await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { cancellationNoticeHours: 2 } });
    const a = await book(`${D}T12:00`);
    expect((await cancelBooking(s.write("bookings.cancel"), a.id, { reason: "customer asked" }, new Date(start.getTime() - 2 * 3_600_000))).cancelledLate).toBe(false);
    const b = await book(`${D}T12:00`, { courtId: (await createCourt(s.write("courts.create"), courtInput({ name: "Q2" }))).id });
    expect((await cancelBooking(s.write("bookings.cancel_late"), b.id, { reason: "customer asked" }, new Date(start.getTime() - 2 * 3_600_000 + 1))).cancelledLate).toBe(true);

    await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { cancellationNoticeHours: 0 } });
    const c = await book(`${D}T15:00`);
    expect((await cancelBooking(s.write("bookings.cancel"), c.id, { reason: "customer asked" }, at(`${D}T15:00`))).cancelledLate).toBe(false);
    const d = await book(`${D}T16:00`);
    expect((await cancelBooking(s.write("bookings.cancel_late"), d.id, { reason: "customer asked" }, new Date(at(`${D}T16:00`).getTime() + 1))).cancelledLate).toBe(true);
  });

  it("allows a status change at the exact start instant but not one millisecond before", async () => {
    const { s, book } = await setup();
    const b = await book(`${D}T09:00`);
    await expect(setBookingStatus(s.write("bookings.update"), b.id, { status: "NO_SHOW" }, new Date(at(`${D}T09:00`).getTime() - 1))).rejects.toMatchObject({ status: 409 });
    expect((await setBookingStatus(s.write("bookings.update"), b.id, { status: "NO_SHOW" }, at(`${D}T09:00`))).status).toBe("NO_SHOW");
  });

  it("filters by a single date bound, a name and a three digit phone fragment", async () => {
    const { s, book } = await setup();
    const p = "(68) 98765-4321";
    await book(`${D}T09:00`, { customer: { name: "Zenaide Prado", phone: p } });
    await book(`${D}T11:00`, { customer: { name: "Outro Nome", phone: phone() } });
    const ctx = s.write("bookings.view");
    expect((await listBookings(ctx, { from: "2031-05-13" })).total).toBe(0);
    expect((await listBookings(ctx, { to: "2031-05-11" })).total).toBe(0);
    expect((await listBookings(ctx, { from: D })).total).toBe(2);
    expect((await listBookings(ctx, { q: "zenaide" })).items.map((i) => i.customer.name)).toEqual(["Zenaide Prado"]);
    expect((await listBookings(ctx, { q: "432" })).items.map((i) => i.customer.name)).toEqual(["Zenaide Prado"]);
    expect((await listBookings(ctx, { q: "43" })).total).toBe(0);
  });
});

describe("public booking boundaries", () => {
  async function publicSetup(settings: Record<string, unknown> = {}) {
    const s = await staffSession("SUPER_ADMIN");
    const host = `${randomUUID().slice(0, 8)}.example.com`;
    await prisma.tenantDomain.create({ data: { tenantId: s.tenant.id, domain: host, status: "ACTIVE", verifiedAt: new Date() } });
    await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { maxAdvanceDays: 5000, minAdvanceMinutes: 0, cancellationNoticeHours: 2, ...settings } });
    const court = await createCourt(s.write("courts.create"), courtInput({ maxDurationMinutes: 60 }));
    const { token } = await createPublicBooking(host, freshIp(), { courtId: court.id, startAt: at(`${D}T12:00`).toISOString(), customer: { name: "Maria Souza", phone: phone() } });
    return { s, host, court, token };
  }

  it("allows cancelling exactly at the deadline and not a millisecond later", async () => {
    const { host, token } = await publicSetup();
    const deadline = at(`${D}T10:00`);
    expect((await getPublicBooking(host, token, deadline)).canCancel).toBe(true);
    expect((await getPublicBooking(host, token, new Date(deadline.getTime() + 1))).canCancel).toBe(false);
    await expect(cancelPublicBooking(host, freshIp(), token, new Date(deadline.getTime() + 1))).rejects.toMatchObject({ status: 403 });
    expect((await cancelPublicBooking(host, freshIp(), token, deadline)).status).toBe("CANCELLED");
  });

  it("never allows cancelling at or after the start, even without notice", async () => {
    const { host, token } = await publicSetup({ cancellationNoticeHours: 0 });
    const start = at(`${D}T12:00`);
    expect((await getPublicBooking(host, token, new Date(start.getTime() - 1))).canCancel).toBe(true);
    expect((await getPublicBooking(host, token, start)).canCancel).toBe(false);
    await expect(cancelPublicBooking(host, freshIp(), token, start)).rejects.toMatchObject({ status: 403 });
  });

  it("refuses bookings on an inactive court and shows the configured colour or the default", async () => {
    const { s, host, court } = await publicSetup();
    expect((await getPublicInfo(host)).settings.primaryColor).toBe("#16a34a");
    await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { publicTheme: { primaryColor: "#123456" } } });
    expect((await getPublicInfo(host)).settings.primaryColor).toBe("#123456");
    await updateCourt(s.write("courts.update"), court.id, courtInput({ maxDurationMinutes: 60, status: "INACTIVE" }));
    await expect(createPublicBooking(host, freshIp(), { courtId: court.id, startAt: at(`${D}T14:00`).toISOString(), customer: { name: "Maria Souza", phone: phone() } })).rejects.toMatchObject({ status: expect.any(Number) });
  });
});
