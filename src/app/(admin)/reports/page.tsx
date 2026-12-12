import Link from "next/link";
import { redirect } from "next/navigation";
import { getReport } from "@/modules/analytics/service";
import { REPORT_TYPES, needsFinance, type ReportType } from "@/modules/analytics/reports";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listCourts } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { PeriodFilter } from "../period-filter";

const TITLES: Record<ReportType, string> = {
  bookings: "Reservas por período",
  "by-court": "Reservas por quadra",
  occupancy: "Ocupação por quadra",
  "peak-hours": "Horários mais procurados",
  "busiest-days": "Dias com maior movimento",
  cancellations: "Cancelamentos",
  "recurring-customers": "Clientes recorrentes",
  "forecast-revenue": "Receita prevista por período",
};
const MAX_ROWS = 200;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("reports.view")) redirect("/");
  const ctx = requirePermission(auth, "reports.view");
  const q = await searchParams;
  const finance = auth.permissions.has("finance.view");
  const types = REPORT_TYPES.filter((t) => finance || !needsFinance(t));
  const type = (types as readonly string[]).includes(q.type) ? (q.type as ReportType) : types[0];
  const query = Object.fromEntries(Object.entries({ range: q.range, from: q.from, to: q.to, courtId: q.courtId }).filter(([, v]) => v));
  const [courts, report] = await Promise.all([
    listCourts(ctx),
    getReport(ctx, type, query).catch((e) => {
      if (e instanceof AppError) return null;
      throw e;
    }),
  ]);
  const csv = `/api/v1/reports/${type}?${new URLSearchParams({ ...query, format: "csv" })}`;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Relatórios</h1>
      <nav className="flex flex-wrap gap-2 text-sm">
        {types.map((t) => (
          <Link key={t} href={`/reports?${new URLSearchParams({ ...query, type: t })}`} className={`rounded border px-3 py-1 ${t === type ? "bg-gray-900 text-white" : ""}`}>{TITLES[t]}</Link>
        ))}
      </nav>
      <PeriodFilter query={q} courts={courts} extra={{ type }} />
      {!report && <p role="alert" className="text-sm text-red-700">Período inválido. Use no máximo 366 dias.</p>}
      {report && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium">{report.title}</h2>
            <a href={csv} className="rounded border px-3 py-1 text-sm underline">Exportar CSV</a>
          </div>
          {report.rows.length === 0 && <p className="text-sm">Nenhum dado no período.</p>}
          {report.rows.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b">{report.columns.map((c) => (<th key={c.key} className="py-2 pr-3">{c.label}</th>))}</tr></thead>
                <tbody>
                  {report.rows.slice(0, MAX_ROWS).map((r, i) => (
                    <tr key={i} className="border-b">{report.columns.map((c) => (<td key={c.key} className="py-1 pr-3">{r[c.key]}</td>))}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {report.rows.length > MAX_ROWS && <p className="text-xs">Mostrando {MAX_ROWS} de {report.rows.length} linhas. O CSV traz todas.</p>}
        </section>
      )}
    </div>
  );
}
