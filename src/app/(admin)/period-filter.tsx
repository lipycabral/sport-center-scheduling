import { Button } from "@/components/ui/button";

const RANGES: Record<string, string> = { today: "Hoje", "7d": "Últimos 7 dias", "30d": "Últimos 30 dias", month: "Este mês", last_month: "Mês anterior", custom: "Período personalizado" };
const field = "rounded border px-2 py-1 text-sm";

export function PeriodFilter({ query, courts, extra }: { query: Record<string, string>; courts: { id: string; name: string }[]; extra?: Record<string, string> }) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-2">
      {Object.entries(extra ?? {}).map(([k, v]) => (<input key={k} type="hidden" name={k} value={v} />))}
      <label className="flex flex-col text-xs">Período
        <select name="range" defaultValue={query.range ?? "30d"} className={field}>
          {Object.entries(RANGES).map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
        </select>
      </label>
      <label className="flex flex-col text-xs">De<input type="date" name="from" defaultValue={query.from} className={field} /></label>
      <label className="flex flex-col text-xs">Até<input type="date" name="to" defaultValue={query.to} className={field} /></label>
      <label className="flex flex-col text-xs">Quadra
        <select name="courtId" defaultValue={query.courtId ?? ""} className={field}>
          <option value="">Todas</option>
          {courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
        </select>
      </label>
      <Button type="submit" variant="outline" size="sm">Aplicar</Button>
    </form>
  );
}
