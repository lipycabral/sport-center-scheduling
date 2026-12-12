import { writeGuard } from "@/modules/auth/guards";
import { setLogo } from "@/modules/tenants/settings";
import { handle, ok } from "@/shared/http/handler";

export const POST = handle(async (req) => {
  const ctx = await writeGuard(req, "settings.manage");
  const file = (await req.formData().catch(() => null))?.get("file");
  return ok({ logoUrl: await setLogo(ctx, file instanceof Blob ? file : null) });
});
