import { authenticateRequest } from "@/modules/auth/session";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => {
  const ctx = await authenticateRequest(req);
  return ok({
    id: ctx.userId,
    name: ctx.name,
    email: ctx.email,
    tenantId: ctx.tenantId,
    isPlatformAdmin: ctx.isPlatformAdmin,
    permissions: [...ctx.permissions].sort(),
  });
});
