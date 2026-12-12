import { z } from "zod";
import { validationError } from "@/shared/errors/app-error";
import { addDays, isLocalDate, localDateOf, localMinuteToUtc } from "@/shared/utils/time";

export const RANGES = ["today", "7d", "30d", "month", "last_month", "custom"] as const;
export const MAX_DAYS = 366;

export const periodQuerySchema = z.object({
  range: z.enum(RANGES).default("30d"),
  from: z.string().refine(isLocalDate, "Invalid date").optional(),
  to: z.string().refine(isLocalDate, "Invalid date").optional(),
  courtId: z.string().uuid().optional(),
});

export type Window = { from: string; to: string; days: string[]; fromUtc: Date; toUtc: Date };
export type Period = Window & { range: (typeof RANGES)[number]; previous: Window };

const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const monthEnd = (d: string) => {
  const [y, m] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

function windowOf(from: string, to: string, tz: string): Window {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return { from, to, days, fromUtc: localMinuteToUtc(from, 0, tz), toUtc: localMinuteToUtc(addDays(to, 1), 0, tz) };
}

export function resolvePeriod(query: z.infer<typeof periodQuerySchema>, tz: string, now: Date): Period {
  const today = localDateOf(now, tz);
  let from = today;
  let to = today;
  if (query.range === "7d") from = addDays(today, -6);
  else if (query.range === "30d") from = addDays(today, -29);
  else if (query.range === "month") [from, to] = [monthStart(today), monthEnd(today)];
  else if (query.range === "last_month") {
    to = addDays(monthStart(today), -1);
    from = monthStart(to);
  } else if (query.range === "custom") {
    if (!query.from || !query.to || query.from > query.to) throw validationError([{ path: ["from"], message: "Invalid custom period" }]);
    [from, to] = [query.from, query.to];
  }
  const length = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  if (length > MAX_DAYS) throw validationError([{ path: ["to"], message: `Period is limited to ${MAX_DAYS} days` }]);
  const prevTo = addDays(from, -1);
  return { range: query.range, ...windowOf(from, to, tz), previous: windowOf(addDays(prevTo, -(length - 1)), prevTo, tz) };
}
