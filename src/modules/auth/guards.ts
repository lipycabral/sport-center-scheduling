import type { PermissionCode } from "./permissions";
import { authenticateRequest, requirePermission, requireWrite } from "./session";
import { assertSameOrigin } from "@/shared/http/request";

export async function readGuard(req: Request, ...codes: PermissionCode[]) {
  return requirePermission(await authenticateRequest(req), ...codes);
}

export async function writeGuard(req: Request, ...codes: PermissionCode[]) {
  assertSameOrigin(req);
  return requireWrite(await authenticateRequest(req), ...codes);
}
