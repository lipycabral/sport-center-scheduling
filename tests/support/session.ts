import { login } from "@/modules/auth/service";
import { authenticate, requireWrite, type AuthContext } from "@/modules/auth/session";
import type { PermissionCode } from "@/modules/auth/permissions";
import { PASSWORD, createStaff } from "./factories";

export const freshIp = () => `10.7.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

export async function signIn(email: string) {
  const { tokens } = await login(email, PASSWORD, { ip: freshIp() });
  return { tokens, ctx: await authenticate(tokens.accessToken), cookie: `access_token=${tokens.accessToken}` };
}

export async function staffSession(role: "SUPER_ADMIN" | "MANAGER" | "ATTENDANT" = "SUPER_ADMIN", tenant?: Parameters<typeof createStaff>[0] extends infer O ? (O extends { tenant?: infer T } ? T : never) : never) {
  const staff = await createStaff({ role, tenant });
  const session = await signIn(staff.user.email);
  return { ...staff, ...session, write: (...codes: PermissionCode[]) => requireWrite(session.ctx, ...codes) };
}

export const withPermissions = (ctx: AuthContext, ...codes: string[]): AuthContext => ({ ...ctx, permissions: new Set(codes) });

export function apiRequest(url: string, method: string, cookie: string, body?: unknown, headers: Record<string, string> = {}) {
  return new Request(`http://localhost:3000${url}`, {
    method,
    headers: { host: "localhost:3000", cookie, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
