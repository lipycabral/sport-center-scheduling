import { readGuard, writeGuard } from "@/modules/auth/guards";
import { getCustomer, updateCustomer } from "@/modules/customers/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle<Ctx>(async (req, { params }) => ok(await getCustomer(await readGuard(req, "customers.view"), parseId((await params).id))));

export const PATCH = handle<Ctx>(async (req, { params }) => {
  const ctx = await writeGuard(req, "customers.update");
  return ok(await updateCustomer(ctx, parseId((await params).id), await req.json().catch(() => ({}))));
});
