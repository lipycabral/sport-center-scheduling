import { GetForm } from "@/components/get-form";
import { SubmitButton } from "@/components/submit-button";

const RANGES: Record<string, string> = { today: "Hoje", "7d": "Últimos 7 dias", "30d": "Últimos 30 dias", month: "Este mês", last_month: "Mês anterior", custom: "Período personalizado" };
const field = "";

export function PeriodFilter({ query, courts, extra }: { query: Record<string, string>; courts: { id: string; name: string }[]; extra?: Record<string, string> }) {
  return (
    <GetForm className="card flex flex-wrap items-end gap-3 p-4">
      {Object.entries(extra ?? {}).map(([k, v]) => (<input key={k} type="hidden" name={k} value={v} />))}
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Período
        <select name="range" defaultValue={query.range ?? "30d"} className={field}>
          {Object.entries(RANGES).map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">De<input type="date" name="from" defaultValue={query.from} className={field} /></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Até<input type="date" name="to" defaultValue={query.to} className={field} /></label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Quadra
        <select name="courtId" defaultValue={query.courtId ?? ""} className={field}>
          <option value="">Todas</option>
          {courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
        </select>
      </label>
      <SubmitButton variant="outline" size="sm">Aplicar</SubmitButton>
    </GetForm>
  );
}
