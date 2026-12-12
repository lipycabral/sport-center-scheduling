import { ZodError } from "zod";
import { AppError, validationError } from "@/shared/errors/app-error";

type Meta = Record<string, unknown>;

export const ok = <T>(data: T, meta: Meta = {}, status = 200) =>
  Response.json({ data, meta, error: null }, { status });

export const fail = (e: AppError) =>
  Response.json(
    { data: null, meta: {}, error: { code: e.code, message: e.message, details: e.details ?? null } },
    { status: e.status },
  );

export function handle<Ctx = unknown>(fn: (req: Request, ctx: Ctx) => Promise<Response>) {
  return async (req: Request, ctx: Ctx) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      if (err instanceof ZodError) return fail(validationError(err.issues));
      if (err instanceof AppError) return fail(err);
      console.error(JSON.stringify({ level: "error", msg: "unhandled", err: String(err) }));
      return fail(new AppError("INTERNAL", 500, "Internal error"));
    }
  };
}
