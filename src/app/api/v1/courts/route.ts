import { readGuard, writeGuard } from "@/modules/auth/guards";
import { createCourt, listCourts } from "@/modules/courts/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => ok(await listCourts(await readGuard(req, "courts.view"))));

export const POST = handle(async (req) => {
  const ctx = await writeGuard(req, "courts.create");
  return ok(await createCourt(ctx, await req.json().catch(() => ({}))), {}, 201);
});
