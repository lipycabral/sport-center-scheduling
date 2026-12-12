import Link from "next/link";
import { redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { buildGrid } from "@/modules/calendar/grid";
import { getCalendar } from "@/modules/calendar/service";
import { AppError } from "@/shared/errors/app-error";
import { addDays, minutesToTime } from "@/shared/utils/time";
import { STATUS_LABEL } from "../bookings/error-messages";

const VIEWS = { day: "Dia", week: "Semana", month: "Mês" } as const;
const BLOCK_REASON: Record<string, string> = { MAINTENANCE: "Manutenção", PRIVATE_EVENT: "Evento particular", UNAVAILABLE: "Indisponível", INTERNAL_USE: "Uso interno" };
const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: "bg-green-100 border-green-400",
  COMPLETED: "bg-gray-100 border-gray-400",
  NO_SHOW: "bg-red-100 border-red-400",
  CANCELLED: "bg-gray-50 border-gray-300 line-through",
};
const field = "rounded border px-2 py-1 text-sm";
const brDate = (d: string) => d.split("-").reverse().join("/");

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("calendar.view")) redirect("/");
  const ctx = requirePermission(auth, "calendar.view");
  const q = await searchParams;
  const params = Object.fromEntries(Object.entries({ view: q.view, date: q.date, courtId: q.courtId, status: q.status }).filter(([, v]) => v));
  let cal: Awaited<ReturnType<typeof getCalendar>>;
  try {
    cal = await getCalendar(ctx, params);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    redirect("/calendar");
  }
  const canCreate = auth.permissions.has("bookings.create");
  const href = (over: Record<string, string | undefined>) => `/calendar?${new URLSearchParams(Object.entries({ view: cal.view, date: cal.date, courtId: q.courtId, status: q.status, ...over }).filter(([, v]) => v) as [string, string][])}`;
  const step = cal.view === "day" ? 1 : cal.view === "week" ? 7 : 0;
  const prev = step ? addDays(cal.date, -step) : addDays(cal.first, -1);
  const next = step ? addDays(cal.date, step) : addDays(cal.last, 1);
  const grid = buildGrid(cal.columns);
  const title = cal.view === "day" ? brDate(cal.date) : cal.view === "week" ? `${brDate(cal.first)} a ${brDate(cal.last)}` : `${cal.first.slice(5, 7)}/${cal.first.slice(0, 4)}`;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Calendário</h1>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <nav className="flex gap-2">
          {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((v) => (
            <Link key={v} href={href({ view: v })} className={`rounded border px-3 py-1 ${cal.view === v ? "bg-gray-900 text-white" : ""}`}>{VIEWS[v]}</Link>
          ))}
        </nav>
        <nav className="flex flex-wrap items-center gap-3">
          <Link href={href({ date: prev })} className="underline" aria-label="Anterior">‹ Anterior</Link>
          <strong>{title}</strong>
          <Link href={href({ date: next })} className="underline" aria-label="Próximo">Próximo ›</Link>
          <Link href={href({ date: undefined })} className="underline">Hoje</Link>
        </nav>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="view" value={cal.view} />
          <input type="hidden" name="date" value={cal.date} />
          <label className="flex flex-col text-xs">Quadra
            <select name="courtId" defaultValue={q.courtId ?? ""} className={field}>
              {cal.view !== "week" && <option value="">Todas</option>}
              {cal.courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
          </label>
          <label className="flex flex-col text-xs">Status
            <select name="status" defaultValue={q.status ?? ""} className={field}>
              <option value="">Ativas</option>
              {Object.entries(STATUS_LABEL).map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
            </select>
          </label>
          <button type="submit" className="rounded border px-3 py-1">Filtrar</button>
        </form>
      </div>

      {cal.courts.length === 0 && <p className="text-sm">Cadastre uma quadra ativa para ver o calendário.</p>}

      {cal.view === "month" && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {cal.days.map((d) => (
            <Link key={d.date} href={href({ view: "day", date: d.date })} className="flex flex-col gap-1 rounded border p-2 text-sm">
              <span className="font-medium">{d.date.slice(8)}/{d.date.slice(5, 7)}</span>
              <span>{d.stats.bookings} reserva(s)</span>
              <span>Ocupação {Math.round(d.stats.occupancy * 100)}%</span>
              <span className="text-xs">{(d.stats.freeMinutes / 60).toFixed(1).replace(".", ",")} h livres</span>
            </Link>
          ))}
        </div>
      )}

      {cal.view !== "month" && cal.columns.length > 0 && grid.rows.length === 0 && <p className="text-sm">Fechado neste período.</p>}
      {cal.view !== "month" && grid.rows.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full table-fixed border-collapse text-xs">
            <thead>
              <tr>
                <th className="w-14 border p-1" />
                {cal.columns.map((c) => (
                  <th key={c.key} className="border p-1">
                    {cal.view === "week" ? <Link href={href({ view: "day", date: c.date })} className="underline">{brDate(c.date).slice(0, 5)}</Link> : <Link href={`/courts/${c.courtId}`} className="underline">{c.label}</Link>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {grid.rows.map((m, r) => (
                <tr key={m} className="h-8">
                  <th scope="row" className="border p-1 text-right font-normal">{minutesToTime(m)}</th>
                  {grid.cells[r].map((cell, ci) => {
                    if (cell === null) return null;
                    const col = cal.columns[ci];
                    if (cell.kind === "closed") return <td key={col.key} className="border bg-gray-100" />;
                    if (cell.kind === "free") {
                      const link = `/bookings/new?${new URLSearchParams({ courtId: col.courtId, date: col.date, time: minutesToTime(cell.startMin) })}`;
                      return (
                        <td key={col.key} className="border p-0">
                          {canCreate ? <Link href={link} className="block h-full min-h-8 w-full hover:bg-green-50" aria-label={`Reservar ${col.label} ${minutesToTime(cell.startMin)}`} /> : null}
                        </td>
                      );
                    }
                    const { item } = cell;
                    return (
                      <td key={col.key} rowSpan={cell.rowSpan} className={`border p-1 align-top ${item.kind === "block" ? "border-amber-400 bg-amber-100" : STATUS_STYLE[item.status ?? "CONFIRMED"]}`}>
                        {item.kind === "booking" ? (
                          <Link href={`/bookings/${item.id}`} className="block underline">{minutesToTime(item.startMin)} {item.label}</Link>
                        ) : (
                          <Link href={`/courts/${col.courtId}#blocks`} className="block">{BLOCK_REASON[item.label] ?? "Bloqueio"}</Link>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
