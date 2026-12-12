import { getPublicInfo } from "@/modules/public-booking/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async (req) => ok(await getPublicInfo(req.headers.get("host"))));
