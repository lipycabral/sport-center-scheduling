import { readGuard, writeGuard } from "@/modules/auth/guards";
import { deleteCourt, getCourt, updateCourt } from "@/modules/courts/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle<Ctx>(async (req, { params }) => {
  const ctx = await readGuard(req, "courts.view");
  return ok(await getCourt(ctx, parseId((await params).id)));
});

export const PATCH = handle<Ctx>(async (req, { params }) => {
  const ctx = await writeGuard(req, "courts.update");
  return ok(await updateCourt(ctx, parseId((await params).id), await req.json().catch(() => ({}))));
});

export const DELETE = handle<Ctx>(async (req, { params }) => {
  const ctx = await writeGuard(req, "courts.delete");
  await deleteCourt(ctx, parseId((await params).id));
  return ok({ deleted: true });
});
