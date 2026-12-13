import { tenantDb } from "@/infrastructure/database/tenant-db";
import { verifyToken } from "@/infrastructure/security/jwt";
import { prisma } from "@/lib/prisma";
import { accessState, type AccessState } from "@/modules/subscriptions/access";
import { forbidden, readOnly, unauthorized } from "@/shared/errors/app-error";
import { readCookie } from "@/shared/http/request";
import type { PermissionCode } from "./permissions";

export { ACCESS_COOKIE, REFRESH_COOKIE } from "./cookie-names";
import { ACCESS_COOKIE } from "./cookie-names";

export type AuthContext = {
  userId: string;
  name: string;
  email: string;
  tenantId: string | null;
  isPlatformAdmin: boolean;
  permissions: ReadonlySet<string>;
  timezone: string | null;
  access: AccessState | null;
};

const loadUser = (id: string) =>
  prisma.user.findUnique({
    where: { id },
    include: {
      tenant: { select: { status: true, timezone: true, subscription: true } },
      role: { include: { permissions: { include: { permission: { select: { code: true } } } } } },
    },
  });

type LoadedUser = NonNullable<Awaited<ReturnType<typeof loadUser>>>;

const isUsable = (user: LoadedUser | null): user is LoadedUser =>
  !!user && user.status === "ACTIVE" && (!user.tenantId || user.tenant?.status === "ACTIVE");

const toContext = (user: LoadedUser): AuthContext => ({
  userId: user.id,
  name: user.name,
  email: user.email,
  tenantId: user.tenantId,
  isPlatformAdmin: user.isPlatformAdmin,
  permissions: new Set(user.role?.permissions.map((p) => p.permission.code) ?? []),
  timezone: user.tenant?.timezone ?? null,
  access: user.tenant?.subscription ? accessState(user.tenant.subscription) : null,
});

export async function authenticate(accessToken: string | undefined): Promise<AuthContext> {
  const payload = accessToken ? await verifyToken(accessToken, "access") : null;
  if (!payload) throw unauthorized();
  const user = await loadUser(payload.sub);
  if (!isUsable(user)) throw unauthorized();
  return toContext(user);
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

export function requireWrite(ctx: AuthContext, ...codes: PermissionCode[]): TenantContext {
  const tenantCtx = requirePermission(ctx, ...codes);
  if (!ctx.access?.canWrite) throw readOnly();
  return tenantCtx;
}

export function requirePlatformAdmin(ctx: AuthContext) {
  if (!ctx.isPlatformAdmin) throw forbidden();
  return ctx;
}
