import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listBookings } from "@/modules/bookings/service";
import { listCourts } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { BOOKING_ERRORS, STATUS_LABEL } from "./error-messages";

const field = "rounded border px-2 py-1 text-sm";

export default async function BookingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("bookings.view")) redirect("/");
  const ctx = requirePermission(auth, "bookings.view");
  const q = await searchParams;
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const courts = await listCourts(ctx);
  const filters = Object.fromEntries(Object.entries({ q: q.q, from: q.from, to: q.to, courtId: q.courtId, status: q.status, page: q.page }).filter(([, v]) => v));
  let result: Awaited<ReturnType<typeof listBookings>> | null = null;
  let invalid = false;
  try {
    result = await listBookings(ctx, filters);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    invalid = true;
  }
  const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });
  const pages = result ? Math.max(1, Math.ceil(result.total / result.pageSize)) : 1;
  const pageLink = (p: number) => `/bookings?${new URLSearchParams({ ...filters, page: String(p) })}`;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Reservas</h1>
        {auth.permissions.has("bookings.create") && <Link href="/bookings/new"><Button>Nova reserva</Button></Link>}
      </div>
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
      {invalid && <p role="alert" className="text-sm text-red-700">{BOOKING_ERRORS.VALIDATION_ERROR}</p>}
      {result && result.items.length === 0 && <p className="text-sm">Nenhuma reserva encontrada.</p>}
      {result && result.items.length > 0 && (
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
      )}
      {result && (
        <nav className="flex items-center gap-3 text-sm">
          {result.page > 1 && <Link href={pageLink(result.page - 1)} className="underline">Anterior</Link>}
          <span>Página {result.page} de {pages} · {result.total} reservas</span>
          {result.page < pages && <Link href={pageLink(result.page + 1)} className="underline">Próxima</Link>}
        </nav>
      )}
    </div>
  );
}
