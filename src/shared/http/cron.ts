import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { unauthorized } from "@/shared/errors/app-error";

export function assertCron(req: Request) {
  const secret = env().CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const ok = !!secret && given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
  if (!ok) throw unauthorized();
}
