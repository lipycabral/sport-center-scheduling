import "dotenv/config";
import { E2E } from "./credentials";
import { hashPassword } from "@/infrastructure/security/password";
import { prisma } from "@/lib/prisma";
import { provisionTenant } from "@/modules/tenants/provision";

async function main() {
  await prisma.rateLimit.deleteMany({ where: { key: { startsWith: "login:" } } });
  if (await prisma.user.findUnique({ where: { email: E2E.email } })) return;
  const { tenant, roles } = await provisionTenant({ name: "E2E", slug: `e2e-${Date.now()}`, timezone: "America/Manaus" });
  await prisma.user.create({
    data: {
      tenantId: tenant.id,
      name: "E2E Attendant",
      email: E2E.email,
      passwordHash: await hashPassword(E2E.password),
      roleId: roles.ATTENDANT,
      emailVerifiedAt: new Date(),
    },
  });
}

main().finally(() => prisma.$disconnect());
