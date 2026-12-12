import { writeGuard } from "@/modules/auth/guards";
import { anonymizeCustomer } from "@/modules/customers/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

export const POST = handle<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const ctx = await writeGuard(req, "customers.anonymize");
  return ok(await anonymizeCustomer(ctx, parseId((await params).id)));
});
