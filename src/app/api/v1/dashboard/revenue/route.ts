import { readGuard } from "@/modules/auth/guards";
import { getRevenue } from "@/modules/analytics/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => ok(await getRevenue(await readGuard(req, "dashboard.view", "finance.view"), Object.fromEntries(new URL(req.url).searchParams))));
