import { getPublicSlots } from "@/modules/public-booking/service";
import { handle, ok } from "@/shared/http/handler";
import { parseId } from "@/shared/utils/ids";

export const GET = handle(async (req) => {
  const q = new URL(req.url).searchParams;
  return ok(await getPublicSlots(req.headers.get("host"), parseId(q.get("courtId") ?? ""), q.get("date") ?? ""));
});
