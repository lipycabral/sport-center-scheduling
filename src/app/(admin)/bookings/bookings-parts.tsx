import Link from "next/link";
import { Button } from "@/components/ui/button";
import type { listBookings } from "@/modules/bookings/service";
import type { listCourts } from "@/modules/courts/service";
import { STATUS_LABEL } from "./error-messages";

const field = "rounded border px-2 py-1 text-sm";

type Result = Awaited<ReturnType<typeof listBookings>>;
type Query = Record<string, string>;

export function FilterForm({ q, courts }: { q: Query; courts: Awaited<ReturnType<typeof listCourts>> }) {
  return (
    <form className="flex flex-wrap items-end gap-2" method="get">
      <label className="flex flex-col text-xs">Cliente ou telefone
        <input name="q" defaultValue={q.q} className={field} />
      </label>
      <label className="flex flex-col text-xs">De
        <input type="date" name="from" defaultValue={q.from} className={field} />
      </label>
      <label className="flex flex-col text-xs">Até
        <input type="date" name="to" defaultValue={q.to} className={field} />
      </label>
      <label className="flex flex-col text-xs">Quadra
        <select name="courtId" defaultValue={q.courtId ?? ""} className={field}>
          <option value="">Todas</option>
          {courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
        </select>
      </label>
      <label className="flex flex-col text-xs">Status
        <select name="status" defaultValue={q.status ?? ""} className={field}>
          <option value="">Todos</option>
          {Object.entries(STATUS_LABEL).map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
        </select>
      </label>
      <Button type="submit" variant="outline" size="sm">Filtrar</Button>
    </form>
  );
}

export function BookingsTable({ result, fmt }: { result: Result; fmt: (d: Date) => string }) {
  return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b"><th className="py-2 pr-3">Início</th><th className="pr-3">Quadra</th><th className="pr-3">Cliente</th><th className="pr-3">Valor</th><th>Status</th></tr>
          </thead>
          <tbody>
            {result.items.map((b) => (
              <tr key={b.id} className="border-b">
                <td className="py-2 pr-3"><Link href={`/bookings/${b.id}`} className="underline">{fmt(b.startAt)}</Link></td>
                <td className="pr-3">{b.court.name}</td>
                <td className="pr-3">{b.customer.name} · {b.customer.phone}</td>
                <td className="pr-3">R$ {b.totalAmount.toString()}</td>
                <td>{STATUS_LABEL[b.status]}{b.cancelledLate ? " (tardia)" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
  );
}

export function PageNav({ result, pages, pageLink }: { result: Result; pages: number; pageLink: (p: number) => string }) {
  return (
      <nav className="flex items-center gap-3 text-sm">
        {result.page > 1 && <Link href={pageLink(result.page - 1)} className="underline">Anterior</Link>}
        <span>Página {result.page} de {pages} · {result.total} reservas</span>
        {result.page < pages && <Link href={pageLink(result.page + 1)} className="underline">Próxima</Link>}
      </nav>
  );
}
