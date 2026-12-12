import { handle, ok } from "@/shared/http/handler";

export const GET = handle(async () => ok({ status: "ok" }));
