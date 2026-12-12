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

import { hashPassword } from "@/infrastructure/security/password";
import { provisionTenant } from "@/modules/tenants/provision";
import type { SystemRoleKey } from "@/modules/auth/permissions";

export const PASSWORD = "correct-horse-battery";
export const emailOf = () => `u-${randomUUID().slice(0, 8)}@example.test`;

export async function createStaff(
  over: { role?: SystemRoleKey; verified?: boolean; status?: "ACTIVE" | "INACTIVE"; tenant?: Awaited<ReturnType<typeof provisionTenant>> } = {},
) {
  const provisioned = over.tenant ?? (await provisionTenant({ name: "T", slug: slugOf(), timezone: "America/Manaus" }));
  const user = await prisma.user.create({
    data: {
      tenantId: provisioned.tenant.id,
      name: "Staff",
      email: emailOf(),
      passwordHash: await hashPassword(PASSWORD),
      roleId: provisioned.roles[over.role ?? "SUPER_ADMIN"],
      status: over.status ?? "ACTIVE",
      emailVerifiedAt: over.verified === false ? null : new Date(),
    },
  });
  return { user, tenant: provisioned.tenant, provisioned };
}
