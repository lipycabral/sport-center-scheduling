import { readGuard, writeGuard } from "@/modules/auth/guards";
import { getSettings, updateSettings } from "@/modules/tenants/settings";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => ok(await getSettings(await readGuard(req, "settings.manage"))));

export const PATCH = handle(async (req) => {
  const ctx = await writeGuard(req, "settings.manage");
  return ok(await updateSettings(ctx, await req.json().catch(() => ({}))));
});
