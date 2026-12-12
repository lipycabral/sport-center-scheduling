import { readGuard } from "@/modules/auth/guards";
import { getOverview } from "@/modules/analytics/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => ok(await getOverview(await readGuard(req, "dashboard.view"), Object.fromEntries(new URL(req.url).searchParams))));
