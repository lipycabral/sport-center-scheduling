import { getPublicBooking } from "@/modules/public-booking/service";
import { handle, ok } from "@/shared/http/handler";

export const GET = handle<{ params: Promise<{ token: string }> }>(async (req, { params }) => ok(await getPublicBooking(req.headers.get("host"), (await params).token)));
