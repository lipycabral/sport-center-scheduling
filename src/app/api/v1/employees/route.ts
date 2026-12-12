import { readGuard, writeGuard } from "@/modules/auth/guards";
import { inviteEmployee, listEmployees } from "@/modules/employees/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => ok(await listEmployees(await readGuard(req, "users.view"))));

export const POST = handle(async (req) => {
  const ctx = await writeGuard(req, "users.create");
  return ok(await inviteEmployee(ctx, await req.json().catch(() => ({}))), {}, 201);
});
