import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { createBooking } from "@/modules/bookings/service";
import { createBlock, createCourt } from "@/modules/courts/service";
import { localToUtc } from "@/shared/utils/time";
import { bookingData, createCustomer } from "../support/factories";
import { staffSession } from "../support/session";

export const TZ = "America/Manaus";
export const DAY = "2031-07-14";
export const at = (local: string) => localToUtc(local, TZ)!;
export const phone = () => `(68) 9${String(Math.floor(10000000 + Math.random() * 89999999))}`;
export const search = (q: Record<string, string> = {}) => Promise.resolve(q);
export const idParams = (id: string) => Promise.resolve({ id });

export async function scenario() {
  const owner = await staffSession("SUPER_ADMIN");
  const host = `${randomUUID().slice(0, 8)}.example.com`;
  await prisma.tenantDomain.create({ data: { tenantId: owner.tenant.id, domain: host, status: "ACTIVE", verifiedAt: new Date() } });
  await prisma.tenantSettings.updateMany({ where: { tenantId: owner.tenant.id }, data: { maxAdvanceDays: 5000, minAdvanceMinutes: 0, cancellationNoticeHours: 2 } });
  const court = await createCourt(owner.write("courts.create"), { name: "Quadra Alfa", sportType: "futsal", hourlyPrice: "100", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE" });
  const second = await createCourt(owner.write("courts.create"), { name: "Quadra Beta", sportType: "society", hourlyPrice: "150", defaultDurationMinutes: 60, minDurationMinutes: 60, maxDurationMinutes: 120, bufferMinutes: 0, status: "ACTIVE" });
  const booking = await createBooking(owner.write("bookings.create"), { courtId: court.id, startAt: at(`${DAY}T09:00`).toISOString(), durationMinutes: 60, customer: { name: "Ana Souza", phone: phone() } });
  await createBlock(owner.write("blocks.manage"), second.id, { startAt: at(`${DAY}T10:00`), endAt: at(`${DAY}T12:00`), reason: "MAINTENANCE" });
  const customer = await createCustomer(owner.tenant.id);
  const past = await prisma.booking.create({
    data: bookingData({ tenantId: owner.tenant.id, courtId: court.id, customerId: customer.id }, new Date(Date.now() - 7_200_000), new Date(Date.now() - 3_600_000), { status: "CONFIRMED" }),
  });
  return { owner, host, court, second, booking, customer, past };
}
