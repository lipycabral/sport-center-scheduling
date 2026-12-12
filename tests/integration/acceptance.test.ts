import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { getOverview, getReport } from "@/modules/analytics/service";
import { cancelBooking, createBooking, getBooking } from "@/modules/bookings/service";
import { createCourt, updateCourt } from "@/modules/courts/service";
import { createPublicBooking } from "@/modules/public-booking/service";
import { updateSettings } from "@/modules/tenants/settings";
import { localToUtc } from "@/shared/utils/time";
import { staffSession } from "../support/session";

const TZ = "America/Manaus";
const at = (local: string) => localToUtc(local, TZ)!;
const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
const NOW = at("2031-06-11T12:00");

describe("acceptance criterion 18: history stays consistent after price and settings changes", () => {
  it("keeps amount, buffer and times of existing bookings when the court price, buffer and settings change", async () => {
    const s = await staffSession("SUPER_ADMIN");
    const court = await createCourt(s.write("courts.create"), { name: "Quadra", sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 15, status: "ACTIVE" });
    const admin = await createBooking(s.write("bookings.create"), { courtId: court.id, startAt: at("2031-06-10T09:00").toISOString(), durationMinutes: 90, customer: { name: "Ana Souza", phone: phone() } }, NOW);
    const host = `${Math.random().toString(16).slice(2, 10)}.example.com`;
    await prisma.tenantDomain.create({ data: { tenantId: s.tenant.id, domain: host, status: "ACTIVE", verifiedAt: new Date() } });
    await prisma.tenantSettings.updateMany({ where: { tenantId: s.tenant.id }, data: { maxAdvanceDays: 730, minAdvanceMinutes: 0 } });
    const publicBooking = await createPublicBooking(host, `10.9.${Math.floor(Math.random() * 250)}.1`, { courtId: court.id, startAt: at("2031-06-12T15:00").toISOString(), customer: { name: "Bia Lima", phone: phone() } }, NOW);

    const before = await prisma.booking.findMany({ where: { tenantId: s.tenant.id }, orderBy: { startAt: "asc" } });
    expect(before.map((b) => b.totalAmount.toString())).toEqual(["150", "100"]);

    await updateCourt(s.write("courts.update"), court.id, { hourlyPrice: "250", bufferMinutes: 0, defaultDurationMinutes: 60 });
    await updateSettings(s.write("settings.manage"), { cancellationNoticeHours: 72, minAdvanceMinutes: 600, name: "Outro Nome" });

    const after = await prisma.booking.findMany({ where: { tenantId: s.tenant.id }, orderBy: { startAt: "asc" } });
    expect(after.map((b) => ({ amount: b.totalAmount.toString(), buffer: b.bufferMinutes, start: b.startAt, end: b.endAt }))).toEqual(before.map((b) => ({ amount: b.totalAmount.toString(), buffer: b.bufferMinutes, start: b.startAt, end: b.endAt })));
    expect((await getBooking(s.write("bookings.view"), admin.id)).totalAmount.toString()).toBe("150");

    const report = await getReport(s.write("reports.view", "finance.view"), "bookings", { range: "custom", from: "2031-06-10", to: "2031-06-12" }, NOW);
    expect(report.rows.map((r) => r.amount)).toEqual([150, 100]);
    expect(publicBooking.token).toBeTruthy();
  });

  it("evaluates a cancellation against the settings in force at cancellation time but never rewrites the amount", async () => {
    const s = await staffSession("SUPER_ADMIN");
    const court = await createCourt(s.write("courts.create"), { name: "Quadra", sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 60, bufferMinutes: 0, status: "ACTIVE" });
    const b = await createBooking(s.write("bookings.create"), { courtId: court.id, startAt: at("2031-06-14T09:00").toISOString(), durationMinutes: 60, customer: { name: "Caio Dias", phone: phone() } }, NOW);
    await updateCourt(s.write("courts.update"), court.id, { hourlyPrice: "999" });
    const cancelled = await cancelBooking(s.write("bookings.cancel"), b.id, { reason: "Mudança de planos" }, NOW);
    expect(cancelled.totalAmount.toString()).toBe("100");
    const overview = await getOverview(s.write("dashboard.view", "finance.view"), { range: "custom", from: "2031-06-14", to: "2031-06-14" }, NOW);
    expect(overview.kpis.revenue).toEqual({ realized: 0, forecast: 0 });
  });
});
