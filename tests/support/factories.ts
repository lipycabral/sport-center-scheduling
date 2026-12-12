import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const slugOf = () => `t-${randomUUID().slice(0, 8)}`;
export const phoneOf = () => `+5568${"9" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;

export async function createTenant() {
  return prisma.tenant.create({ data: { name: "Test", slug: slugOf(), timezone: "America/Manaus" } });
}

export async function createCourt(tenantId: string, over: { bufferMinutes?: number } = {}) {
  return prisma.court.create({
    data: { tenantId, name: "Court", sportType: "futsal", hourlyPrice: "100.00", ...over },
  });
}

export async function createCustomer(tenantId: string) {
  const phone = phoneOf();
  return prisma.customer.create({ data: { tenantId, name: "Customer", phone, phoneNormalized: phone } });
}

export const hour = (h: number, m = 0) => new Date(Date.UTC(2030, 0, 1, h, m));

export function bookingData(
  t: { tenantId: string; courtId: string; customerId: string },
  startAt: Date,
  endAt: Date,
  over: { bufferMinutes?: number; status?: "CONFIRMED" | "CANCELLED" } = {},
) {
  return {
    ...t,
    startAt,
    endAt,
    totalAmount: "100.00",
    source: "ADMIN" as const,
    publicToken: randomBytes(16).toString("hex"),
    ...over,
  };
}
