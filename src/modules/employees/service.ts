import { z } from "zod";
import { revokeUserSessions } from "@/modules/auth/sessions";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/modules/audit";
import { createAuthToken } from "@/modules/auth/auth-tokens";
import { sendInviteEmail } from "@/modules/auth/emails";
import type { TenantContext } from "@/modules/auth/session";
import { conflict, forbidden, notFound, validationError } from "@/shared/errors/app-error";
import { parse } from "@/shared/http/validate";

const inviteSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(30).nullable()).optional(),
  roleId: z.string().uuid(),
});
const updateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.preprocess((v) => (v === "" ? null : v), z.string().trim().max(30).nullable()).optional(),
  roleId: z.string().uuid().optional(),
});

const publicFields = { id: true, name: true, email: true, phone: true, status: true, roleId: true, emailVerifiedAt: true, lastLoginAt: true, createdAt: true, role: { select: { id: true, name: true, systemKey: true } } } as const;

const present = <T extends { emailVerifiedAt: Date | null }>(u: T) => ({ ...u, invitePending: u.emailVerifiedAt === null });

export async function listRoles(ctx: TenantContext) {
  return ctx.db.role.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, systemKey: true, description: true } });
}

export async function listEmployees(ctx: TenantContext) {
  const rows = await ctx.db.user.findMany({ orderBy: { name: "asc" }, select: publicFields });
  return rows.map(present);
}

export async function getEmployee(ctx: TenantContext, id: string) {
  const user = await ctx.db.user.findFirst({ where: { id }, select: publicFields });
  if (!user) throw notFound("Employee not found");
  return present(user);
}

async function assertAssignable(ctx: TenantContext, roleId: string) {
  const role = await ctx.db.role.findFirst({ where: { id: roleId }, include: { permissions: { include: { permission: { select: { code: true } } } } } });
  if (!role) throw validationError([{ path: ["roleId"], message: "Unknown role" }]);
  if (role.permissions.some((p) => !ctx.permissions.has(p.permission.code))) throw forbidden("You cannot assign a role with more permissions than your own");
  return role;
}

async function sendInvite(ctx: TenantContext, user: { id: string; name: string; email: string }) {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { name: true } });
  await sendInviteEmail(user.email, user.name, tenant.name, await createAuthToken(user.id, "INVITE"));
}

export async function inviteEmployee(ctx: TenantContext, input: unknown) {
  const data = parse(inviteSchema, input);
  await assertAssignable(ctx, data.roleId);
  if (await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } })) throw conflict("This e-mail is already registered");

  let user;
  try {
    user = await ctx.db.user.create({ data: { name: data.name, email: data.email, phone: data.phone ?? null, roleId: data.roleId } as never });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") throw conflict("This e-mail is already registered");
    throw err;
  }
  await sendInvite(ctx, user);
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "employee.invited", entityType: "user", entityId: user.id, newValues: { roleId: data.roleId } });
  return getEmployee(ctx, user.id);
}

export async function resendInvite(ctx: TenantContext, id: string) {
  const user = await ctx.db.user.findFirst({ where: { id } });
  if (!user) throw notFound("Employee not found");
  if (user.emailVerifiedAt) throw conflict("This employee already accepted the invite");
  await sendInvite(ctx, user);
  return getEmployee(ctx, id);
}

async function withAdminLock<T>(ctx: TenantContext, fn: (tx: Parameters<Parameters<TenantContext["db"]["$transaction"]>[0]>[0]) => Promise<T>) {
  return ctx.db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`admins:${ctx.tenantId}`}, 0))`;
    return fn(tx);
  });
}

async function otherActiveSuperAdmins(tx: Parameters<Parameters<TenantContext["db"]["$transaction"]>[0]>[0], excludeId: string) {
  return tx.user.count({ where: { id: { not: excludeId }, status: "ACTIVE", role: { systemKey: "SUPER_ADMIN" } } });
}

export async function updateEmployee(ctx: TenantContext, id: string, input: unknown) {
  const patch = parse(updateSchema, input);
  const before = await getEmployee(ctx, id);
  if (patch.roleId && patch.roleId !== before.roleId) {
    if (id === ctx.userId) throw forbidden("You cannot change your own role");
    await assertAssignable(ctx, patch.roleId);
  }
  await withAdminLock(ctx, async (tx) => {
    if (patch.roleId && patch.roleId !== before.roleId && before.role?.systemKey === "SUPER_ADMIN" && before.status === "ACTIVE" && (await otherActiveSuperAdmins(tx, id)) === 0) {
      throw conflict("The establishment needs at least one active Super Admin");
    }
    await tx.user.update({ where: { id }, data: { ...(patch.name ? { name: patch.name } : {}), ...(patch.phone !== undefined ? { phone: patch.phone } : {}), ...(patch.roleId ? { roleId: patch.roleId } : {}) } });
  });
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: "employee.updated", entityType: "user", entityId: id, oldValues: { name: before.name, roleId: before.roleId }, newValues: { name: patch.name ?? before.name, roleId: patch.roleId ?? before.roleId } });
  return getEmployee(ctx, id);
}

export async function setEmployeeStatus(ctx: TenantContext, id: string, status: "ACTIVE" | "INACTIVE") {
  const before = await getEmployee(ctx, id);
  if (before.status === status) return before;
  if (status === "INACTIVE") {
    if (id === ctx.userId) throw forbidden("You cannot deactivate yourself");
    await withAdminLock(ctx, async (tx) => {
      if (before.role?.systemKey === "SUPER_ADMIN" && (await otherActiveSuperAdmins(tx, id)) === 0) {
        throw conflict("The establishment needs at least one active Super Admin");
      }
      await tx.user.update({ where: { id }, data: { status } });
    });
    await revokeUserSessions(id);
  } else {
    await ctx.db.user.update({ where: { id }, data: { status } });
  }
  await recordAudit({ tenantId: ctx.tenantId, userId: ctx.userId, action: status === "INACTIVE" ? "employee.deactivated" : "employee.activated", entityType: "user", entityId: id });
  return getEmployee(ctx, id);
}
