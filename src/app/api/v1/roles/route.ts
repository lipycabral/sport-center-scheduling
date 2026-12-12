import { readGuard } from "@/modules/auth/guards";
import { listRoles } from "@/modules/employees/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => ok(await listRoles(await readGuard(req, "users.view"))));
