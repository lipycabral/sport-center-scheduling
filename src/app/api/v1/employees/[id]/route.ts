import { readGuard, writeGuard } from "@/modules/auth/guards";
import { getEmployee, updateEmployee } from "@/modules/employees/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle<Ctx>(async (req, { params }) => ok(await getEmployee(await readGuard(req, "users.view"), parseId((await params).id))));

export const PATCH = handle<Ctx>(async (req, { params }) => {
  const ctx = await writeGuard(req, "users.update");
  return ok(await updateEmployee(ctx, parseId((await params).id), await req.json().catch(() => ({}))));
});
