import { readGuard, writeGuard } from "@/modules/auth/guards";
import { createBlock, listBlocks } from "@/modules/courts/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle<Ctx>(async (req, { params }) => {
  const ctx = await readGuard(req, "courts.view");
  return ok(await listBlocks(ctx, parseId((await params).id)));
});

export const POST = handle<Ctx>(async (req, { params }) => {
  const ctx = await writeGuard(req, "blocks.manage");
  const { cancelAffected, cancellationReason, ...block } = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await createBlock(ctx, parseId((await params).id), block, { cancelAffected, cancellationReason });
  return ok(result, {}, 201);
});
