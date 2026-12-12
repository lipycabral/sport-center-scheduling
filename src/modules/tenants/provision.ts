import { prisma } from "@/lib/prisma";
import { PERMISSIONS, SYSTEM_ROLES, type SystemRoleKey } from "@/modules/auth/permissions";

export async function syncPermissions() {
  await prisma.$transaction(
    Object.entries(PERMISSIONS).map(([code, description]) =>
      prisma.permission.upsert({ where: { code }, create: { code, description }, update: { description } }),
    ),
  );
}

type ProvisionInput = {
  name: string;
  slug: string;
  timezone: string;
  trialDays?: number;
  owner?: { name: string; email: string; passwordHash: string };
};

export async function provisionTenant(input: ProvisionInput) {
  await syncPermissions();
  const permissions = await prisma.permission.findMany();
  const idByCode = new Map(permissions.map((p) => [p.code, p.id]));
  const trialEndsAt = new Date(Date.now() + (input.trialDays ?? 14) * 86_400_000);

  return prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: input.name,
        slug: input.slug,
        timezone: input.timezone,
        settings: { create: {} },
        subscription: { create: { trialEndsAt } },
      },
    });
    const roles = {} as Record<SystemRoleKey, string>;
    for (const key of Object.keys(SYSTEM_ROLES) as SystemRoleKey[]) {
      const def = SYSTEM_ROLES[key];
      const role = await tx.role.create({
        data: {
          tenantId: tenant.id,
          systemKey: key,
          name: def.name,
          description: def.description,
          isSystem: true,
          permissions: { create: def.permissions.map((code) => ({ permissionId: idByCode.get(code)! })) },
        },
      });
      roles[key] = role.id;
    }
    const owner = input.owner
      ? await tx.user.create({
          data: { tenantId: tenant.id, roleId: roles.SUPER_ADMIN, ...input.owner },
        })
      : null;
    return { tenant, roles, owner };
  });
}

export async function syncSystemRoles() {
  await syncPermissions();
  const idByCode = new Map((await prisma.permission.findMany()).map((p) => [p.code, p.id]));
  const roles = await prisma.role.findMany({ where: { isSystem: true, systemKey: { not: null } }, include: { permissions: true } });
  for (const role of roles) {
    const def = SYSTEM_ROLES[role.systemKey as SystemRoleKey];
    if (!def) continue;
    const wanted = new Set(def.permissions.map((c) => idByCode.get(c)!));
    const have = new Set(role.permissions.map((p) => p.permissionId));
    const missing = [...wanted].filter((id) => !have.has(id));
    if (missing.length > 0) {
      await prisma.rolePermission.createMany({ data: missing.map((permissionId) => ({ roleId: role.id, permissionId })) });
    }
  }
}
