import { writeGuard } from "@/modules/auth/guards";
import { removeBlock } from "@/modules/courts/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

export const DELETE = handle<{ params: Promise<{ id: string; blockId: string }> }>(async (req, { params }) => {
  const ctx = await writeGuard(req, "blocks.manage");
  const { id, blockId } = await params;
  await removeBlock(ctx, parseId(id), parseId(blockId));
  return ok({ deleted: true });
});
