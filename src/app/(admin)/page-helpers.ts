export const pick = (q: Record<string, string>, keys: string[]) => Object.fromEntries(keys.filter((k) => q[k]).map((k) => [k, q[k]]));

export { brl } from "@/shared/utils/money";

export const pageCount = (result: { total: number; pageSize: number } | null) => (result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1);

export const dateTimeFormatter = (tz: string) => (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });
