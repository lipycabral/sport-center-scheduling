import { tenantDb } from "@/infrastructure/database/tenant-db";
import { verifyToken } from "@/infrastructure/security/jwt";
import { prisma } from "@/lib/prisma";
import { forbidden, unauthorized } from "@/shared/errors/app-error";
import { readCookie } from "@/shared/http/request";
import type { PermissionCode } from "./permissions";

export const ACCESS_COOKIE = "access_token";
export const REFRESH_COOKIE = "refresh_token";

export type AuthContext = {
  userId: string;
  name: string;
  email: string;
  tenantId: string | null;
  isPlatformAdmin: boolean;
  permissions: ReadonlySet<string>;
};

export async function authenticate(accessToken: string | undefined): Promise<AuthContext> {
  const payload = accessToken ? await verifyToken(accessToken, "access") : null;
  if (!payload) throw unauthorized();

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: {
      tenant: { select: { status: true } },
      role: { include: { permissions: { include: { permission: { select: { code: true } } } } } },
    },
  });
  if (!user || user.status !== "ACTIVE" || (user.tenantId && user.tenant?.status !== "ACTIVE")) throw unauthorized();

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    tenantId: user.tenantId,
    isPlatformAdmin: user.isPlatformAdmin,
    permissions: new Set(user.role?.permissions.map((p) => p.permission.code) ?? []),
  };
}

export const authenticateRequest = (req: Request) => authenticate(readCookie(req, ACCESS_COOKIE));

export function can(ctx: AuthContext, code: PermissionCode) {
  return ctx.permissions.has(code);
}

export type TenantContext = AuthContext & { tenantId: string; db: ReturnType<typeof tenantDb> };

export function requirePermission(ctx: AuthContext, ...codes: PermissionCode[]): TenantContext {
  if (!ctx.tenantId) throw forbidden();
  if (!codes.every((c) => ctx.permissions.has(c))) throw forbidden();
  return { ...ctx, tenantId: ctx.tenantId, db: tenantDb(ctx.tenantId) };
}

export function requirePlatformAdmin(ctx: AuthContext) {
  if (!ctx.isPlatformAdmin) throw forbidden();
  return ctx;
}
