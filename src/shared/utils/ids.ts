import { z } from "zod";
import { notFound } from "@/shared/errors/app-error";

const uuid = z.string().uuid();

export function parseId(value: string): string {
  const parsed = uuid.safeParse(value);
  if (!parsed.success) throw notFound();
  return parsed.data;
}
