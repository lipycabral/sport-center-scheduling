export function isExclusionViolation(err: unknown): boolean {
  const seen = new Set<unknown>();
  let cur: unknown = err;
  while (cur && typeof cur === "object" && !seen.has(cur)) {
    seen.add(cur);
    const e = cur as { code?: unknown; originalCode?: unknown; cause?: unknown; meta?: { driverAdapterError?: unknown } };
    if (e.code === "23P01" || e.originalCode === "23P01") return true;
    cur = e.cause ?? e.meta?.driverAdapterError;
  }
  return /23P01|exclusion constraint/i.test(String(err));
}
