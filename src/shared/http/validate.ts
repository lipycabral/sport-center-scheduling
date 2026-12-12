import { ZodError, type ZodType } from "zod";
import { validationError } from "@/shared/errors/app-error";

export function parse<T>(schema: ZodType<T>, input: unknown): T {
  try {
    return schema.parse(input);
  } catch (err) {
    if (err instanceof ZodError) throw validationError(err.issues);
    throw err;
  }
}
