import "dotenv/config";
import { E2E, OWNER, PLATFORM } from "./credentials";
import { hashPassword } from "@/infrastructure/security/password";
import { prisma } from "@/lib/prisma";
import { provisionTenant } from "@/modules/tenants/provision";

async function main() {
  await prisma.rateLimit.deleteMany({ where: { OR: [{ key: { startsWith: "login:" } }, { key: { startsWith: "signup:" } }] } });
  const passwordHash = await hashPassword(E2E.password);

  if (!(await prisma.user.findUnique({ where: { email: E2E.email } }))) {
    const { tenant, roles } = await provisionTenant({ name: E2E.tenantName, slug: `e2e-${Date.now()}`, timezone: "America/Manaus" });
    await prisma.user.create({
      data: { tenantId: tenant.id, name: "E2E Attendant", email: E2E.email, passwordHash, roleId: roles.ATTENDANT, emailVerifiedAt: new Date() },
    });
  }

  const attendant = await prisma.user.findUniqueOrThrow({ where: { email: E2E.email } });
  await prisma.tenantDomain.upsert({
    where: { domain: E2E.host.replace(/:\d+$/, "") },
    create: { tenantId: attendant.tenantId!, domain: E2E.host.replace(/:\d+$/, ""), status: "ACTIVE", verifiedAt: new Date() },
    update: {},
  });
  await prisma.tenantDomain.deleteMany({ where: { domain: "owner-e2e.example.com" } });

  if (!(await prisma.user.findUnique({ where: { email: OWNER.email } }))) {
    await provisionTenant({
      name: "E2E Owner Arena",
      slug: `e2e-owner-${Date.now()}`,
      timezone: "America/Manaus",
      owner: { name: "E2E Owner", email: OWNER.email, passwordHash },
    });
    await prisma.user.update({ where: { email: OWNER.email }, data: { emailVerifiedAt: new Date() } });
  }

  await prisma.user.upsert({
    where: { email: PLATFORM.email },
    create: { name: "E2E Platform", email: PLATFORM.email, passwordHash, isPlatformAdmin: true, emailVerifiedAt: new Date() },
    update: {},
  });
}

main().finally(() => prisma.$disconnect());
