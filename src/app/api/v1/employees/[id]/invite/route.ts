import { writeGuard } from "@/modules/auth/guards";
import { resendInvite } from "@/modules/employees/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

export const POST = handle<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const ctx = await writeGuard(req, "users.create");
  return ok(await resendInvite(ctx, parseId((await params).id)));
});
