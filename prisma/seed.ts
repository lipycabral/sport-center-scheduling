import "dotenv/config";
import argon2 from "argon2";
import { prisma } from "../src/lib/prisma";
import { provisionTenant, syncSystemRoles } from "../src/modules/tenants/provision";

async function main() {
  await syncSystemRoles();

  for (const [code, name, maxCourts] of [["starter", "Starter", 3], ["pro", "Pro", 8], ["unlimited", "Ilimitado", null]] as const) {
    await prisma.plan.upsert({ where: { code }, create: { code, name, maxCourts }, update: {} });
  }

  const email = process.env.PLATFORM_ADMIN_EMAIL;
  const password = process.env.PLATFORM_ADMIN_PASSWORD;
  if (email && password) {
    await prisma.user.upsert({
      where: { email: email.toLowerCase() },
      create: {
        name: "Platform Admin",
        email: email.toLowerCase(),
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
        isPlatformAdmin: true,
        emailVerifiedAt: new Date(),
      },
      update: {},
    });
  }

  if (process.env.NODE_ENV !== "production" && !(await prisma.tenant.findUnique({ where: { slug: "demo" } }))) {
    const { tenant } = await provisionTenant({ name: "Arena Demo", slug: "demo", timezone: "America/Manaus" });
    await prisma.court.create({
      data: { tenantId: tenant.id, name: "Quadra 01", sportType: "futsal", hourlyPrice: "100.00" },
    });
  }
}

main().finally(() => prisma.$disconnect());
