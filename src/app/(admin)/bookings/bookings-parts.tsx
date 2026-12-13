import Link from "next/link";
import type { listBookings } from "@/modules/bookings/service";
import type { listCourts } from "@/modules/courts/service";
import { STATUS_LABEL } from "./error-messages";
import { SubmitButton } from "@/components/submit-button";
import { brl } from "../page-helpers";

const field = "";

type Result = Awaited<ReturnType<typeof listBookings>>;
type Query = Record<string, string>;

export function FilterForm({ q, courts }: { q: Query; courts: Awaited<ReturnType<typeof listCourts>> }) {
  return (
    <form className="card flex flex-wrap items-end gap-3 p-4" method="get">
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Cliente ou telefone
        <input name="q" defaultValue={q.q} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">De
        <input type="date" name="from" defaultValue={q.from} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Até
        <input type="date" name="to" defaultValue={q.to} className={field} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Quadra
        <select name="courtId" defaultValue={q.courtId ?? ""} className={field}>
          <option value="">Todas</option>
          {courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Status
        <select name="status" defaultValue={q.status ?? ""} className={field}>
          <option value="">Todos</option>
          {Object.entries(STATUS_LABEL).map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
        </select>
      </label>
      <SubmitButton variant="outline" size="sm">Filtrar</SubmitButton>
    </form>
  );
}

export function BookingsTable({ result, fmt }: { result: Result; fmt: (d: Date) => string }) {
  return (
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr><th>Início</th><th>Quadra</th><th>Cliente</th><th>Valor</th><th>Status</th></tr>
          </thead>
          <tbody>
            {result.items.map((b) => (
              <tr key={b.id}>
                <td><Link href={`/bookings/${b.id}`} className="underline">{fmt(b.startAt)}</Link></td>
                <td>{b.court.name}</td>
                <td>{b.customer.name} · {b.customer.phone}</td>
                <td>{brl(b.totalAmount)}</td>
                <td><span className={`pill pill-${b.status.toLowerCase()}`}>{STATUS_LABEL[b.status]}{b.cancelledLate ? " (tardia)" : ""}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
  );
}

export function PageNav({ result, pages, pageLink }: { result: Result; pages: number; pageLink: (p: number) => string }) {
  return (
      <nav className="flex items-center justify-center gap-4 text-sm">
        {result.page > 1 && <Link href={pageLink(result.page - 1)} className="underline">Anterior</Link>}
        <span>Página {result.page} de {pages} · {result.total} reservas</span>
        {result.page < pages && <Link href={pageLink(result.page + 1)} className="underline">Próxima</Link>}
      </nav>
  );
}
