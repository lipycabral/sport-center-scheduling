import type { TenantContext } from "@/modules/auth/session";
import { forbidden, notFound } from "@/shared/errors/app-error";
import { loadDataset } from "./dataset";
import { overview } from "./metrics";
import { buildReport, needsFinance, REPORT_TYPES, toCsv, type ReportType } from "./reports";

export const getOverview = async (ctx: TenantContext, query: unknown, now = new Date()) =>
  overview(await loadDataset(ctx, query, now), ctx.permissions.has("finance.view"));

export async function getRevenue(ctx: TenantContext, query: unknown, now = new Date()) {
  if (!ctx.permissions.has("finance.view")) throw forbidden();
  const { period, kpis, charts } = await getOverview(ctx, query, now);
  return { period, revenue: kpis.revenue, courts: charts.courts.map((c) => ({ court: c.court, realized: c.realized, forecast: c.forecast })) };
}

export async function getReport(ctx: TenantContext, type: string, query: unknown, now = new Date()) {
  if (!(REPORT_TYPES as readonly string[]).includes(type)) throw notFound("Unknown report");
  const finance = ctx.permissions.has("finance.view");
  if (needsFinance(type as ReportType) && !finance) throw forbidden();
  return buildReport(await loadDataset(ctx, query, now), type as ReportType, finance);
}

export const reportCsv = async (ctx: TenantContext, type: string, query: unknown, now = new Date()) => toCsv(await getReport(ctx, type, query, now));
