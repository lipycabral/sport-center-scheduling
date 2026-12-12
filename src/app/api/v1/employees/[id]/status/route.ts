import { z } from "zod";
import { writeGuard } from "@/modules/auth/guards";
import { setEmployeeStatus } from "@/modules/employees/service";
import { handle, ok } from "@/shared/http/handler";
import { parse } from "@/shared/http/validate";
import { parseId } from "@/shared/utils/ids";

export const POST = handle<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const ctx = await writeGuard(req, "users.deactivate");
  const { status } = parse(z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }), await req.json().catch(() => ({})));
  return ok(await setEmployeeStatus(ctx, parseId((await params).id), status));
});
