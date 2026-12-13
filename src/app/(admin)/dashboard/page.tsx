import { redirect } from "next/navigation";
import { Bars } from "@/components/bars";
import { getOverview } from "@/modules/analytics/service";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listCourts } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { PeriodFilter } from "../period-filter";
import { STATUS_LABEL } from "../bookings/error-messages";
import { Toast } from "@/components/toast";

const brl = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (n: number) => `${n.toLocaleString("pt-BR")}%`;
const brDate = (d: string) => d.split("-").reverse().join("/");

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-1 card p-5">
      <span className="text-sm font-medium text-muted-foreground">{label}</span>
      <strong className="text-3xl font-extrabold tracking-tight">{value}</strong>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}

const change = (c: { previous: number; change: number | null }) => (c.change === null ? `Anterior: ${c.previous}` : `${c.change > 0 ? "+" : ""}${c.change.toLocaleString("pt-BR")}% sobre o anterior (${c.previous})`);

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("dashboard.view")) redirect("/");
  const ctx = requirePermission(auth, "dashboard.view");
  const q = await searchParams;
  const query = Object.fromEntries(Object.entries({ range: q.range, from: q.from, to: q.to, courtId: q.courtId }).filter(([, v]) => v));
  const [courts, data] = await Promise.all([
    listCourts(ctx),
    getOverview(ctx, query).catch((e) => {
      if (e instanceof AppError) return null;
      throw e;
    }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-extrabold tracking-tight">Dashboard</h1>
      <PeriodFilter query={q} courts={courts} />
      {!data && <Toast kind="error">Período inválido. Use no máximo 366 dias.</Toast>}
      {data && (
        <>
          <p className="text-sm">Período: {brDate(data.period.from)} a {brDate(data.period.to)}</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Card label="Reservas de hoje" value={String(data.kpis.today.current)} hint={`Ontem: ${data.kpis.today.previous}`} />
            <Card label="Reservas no período" value={String(data.kpis.bookings.current)} hint={change(data.kpis.bookings)} />
            <Card label="Reservas futuras confirmadas" value={String(data.kpis.futureConfirmed)} />
            <Card label="Taxa de ocupação" value={pct(data.kpis.occupancy.percent)} hint={`${data.kpis.occupancy.bookedHours} h de ${data.kpis.occupancy.availableHours} h`} />
            {"revenue" in data.kpis && data.kpis.revenue && (
              <>
                <Card label="Receita realizada" value={brl(data.kpis.revenue.realized)} hint="Reservas concluídas" />
                <Card label="Receita prevista" value={brl(data.kpis.revenue.forecast)} hint="Confirmadas futuras. Não é dinheiro recebido." />
              </>
            )}
            <Card label="Cancelamentos" value={String(data.kpis.cancellations.count)} hint={pct(data.kpis.cancellations.percent)} />
            <Card label="Clientes" value={String(data.kpis.customers.total)} hint={`${data.kpis.customers.new} novos · ${data.kpis.customers.recurring} recorrentes`} />
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Bars title="Reservas por dia" rows={data.charts.bookingsPerDay.map((d) => ({ label: brDate(d.date).slice(0, 5), value: d.count }))} />
            <Bars title="Reservas por horário" rows={data.charts.bookingsPerHour.map((h) => ({ label: `${String(h.hour).padStart(2, "0")}:00`, value: h.count }))} />
            <Bars title="Distribuição por status" rows={data.charts.statusDistribution.map((s) => ({ label: STATUS_LABEL[s.status], value: s.count }))} />
            <Bars title="Ocupação por quadra" unit="%" rows={data.charts.courts.map((c) => ({ label: c.court, value: c.occupancy }))} />
            <Bars title="Desempenho das quadras (reservas)" rows={data.charts.courts.map((c) => ({ label: c.court, value: c.bookings }))} />
          </div>
        </>
      )}
    </div>
  );
}
