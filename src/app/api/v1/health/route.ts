import { prisma } from "@/lib/prisma";
import { AppError } from "@/shared/errors/app-error";
import { fail, handle, ok } from "@/shared/http/handler";
import { errorFields, log } from "@/shared/log";

export const GET = handle(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    log.error("health check failed", errorFields(err));
    return fail(new AppError("INTERNAL", 503, "Database unavailable"));
  }
  return ok({ status: "ok" });
});
