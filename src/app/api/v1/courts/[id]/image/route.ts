import { writeGuard } from "@/modules/auth/guards";
import { setCourtImage } from "@/modules/courts/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

export const POST = handle<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const ctx = await writeGuard(req, "courts.update");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  return ok({ imageUrl: await setCourtImage(ctx, parseId((await params).id), file instanceof Blob ? file : null) });
});
