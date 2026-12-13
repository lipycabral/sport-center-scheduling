import Link from "next/link";
import type { buildGrid } from "@/modules/calendar/grid";
import type { getCalendar } from "@/modules/calendar/service";
import { minutesToTime } from "@/shared/utils/time";
import { STATUS_LABEL } from "../bookings/error-messages";

export const VIEWS = { day: "Dia", week: "Semana", month: "Mês" } as const;
const BLOCK_REASON: Record<string, string> = { MAINTENANCE: "Manutenção", PRIVATE_EVENT: "Evento particular", UNAVAILABLE: "Indisponível", INTERNAL_USE: "Uso interno" };
const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: "bg-green-100 border-green-400",
  COMPLETED: "bg-gray-100 border-gray-400",
  NO_SHOW: "bg-red-100 border-red-400",
  CANCELLED: "bg-gray-50 border-gray-300 line-through",
};
const field = "rounded border px-2 py-1 text-sm";
export const brDate = (d: string) => d.split("-").reverse().join("/");

export type Cal = Awaited<ReturnType<typeof getCalendar>>;
type Grid = ReturnType<typeof buildGrid>;
export type Href = (over: Record<string, string | undefined>) => string;
type Query = Record<string, string>;
type Cell = NonNullable<Grid["cells"][number][number]>;

export function ViewTabs({ cal, href }: { cal: Cal; href: Href }) {
  return (
    <nav className="flex gap-2">
      {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((v) => (
        <Link key={v} href={href({ view: v })} className={`rounded border px-3 py-1 ${cal.view === v ? "bg-gray-900 text-white" : ""}`}>{VIEWS[v]}</Link>
      ))}
    </nav>
  );
}

export function Pager({ title, prev, next, href }: { title: string; prev: string; next: string; href: Href }) {
  return (
    <nav className="flex flex-wrap items-center gap-3">
      <Link href={href({ date: prev })} className="underline" aria-label="Anterior">‹ Anterior</Link>
      <strong>{title}</strong>
      <Link href={href({ date: next })} className="underline" aria-label="Próximo">Próximo ›</Link>
      <Link href={href({ date: undefined })} className="underline">Hoje</Link>
    </nav>
  );
}

export function Filters({ cal, q }: { cal: Cal; q: Query }) {
  return (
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
      <button type="submit" className="h-10 rounded-xl border border-input bg-white px-4 text-sm font-semibold hover:border-primary">Filtrar</button>
    </form>
  );
}

export function MonthGrid({ cal, href }: { cal: Cal; href: Href }) {
  return (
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
  );
}

function ColumnHead({ cal, column, href }: { cal: Cal; column: Cal["columns"][number]; href: Href }) {
  const target = cal.view === "week" ? href({ view: "day", date: column.date }) : `/courts/${column.courtId}`;
  const text = cal.view === "week" ? brDate(column.date).slice(0, 5) : column.label;
  return (
    <th className="border p-1">
      <Link href={target} className="underline">{text}</Link>
    </th>
  );
}

function FreeCell({ column, startMin, canCreate }: { column: Cal["columns"][number]; startMin: number; canCreate: boolean }) {
  const link = `/bookings/new?${new URLSearchParams({ courtId: column.courtId, date: column.date, time: minutesToTime(startMin) })}`;
  return (
    <td className="border p-0">
      {canCreate ? <Link href={link} className="block h-full min-h-8 w-full hover:bg-green-50" aria-label={`Reservar ${column.label} ${minutesToTime(startMin)}`} /> : null}
    </td>
  );
}

function ItemCell({ cell, column }: { cell: Extract<Cell, { kind: "item" }>; column: Cal["columns"][number] }) {
  const { item } = cell;
  const style = item.kind === "block" ? "border-amber-400 bg-amber-100" : STATUS_STYLE[item.status ?? "CONFIRMED"];
  return (
    <td rowSpan={cell.rowSpan} className={`border p-1 align-top ${style}`}>
      {item.kind === "booking" ? (
        <Link href={`/bookings/${item.id}`} className="block underline">{minutesToTime(item.startMin)} {item.label}</Link>
      ) : (
        <Link href={`/courts/${column.courtId}#blocks`} className="block">{BLOCK_REASON[item.label] ?? "Bloqueio"}</Link>
      )}
    </td>
  );
}

function GridCell({ cell, column, canCreate }: { cell: Cell; column: Cal["columns"][number]; canCreate: boolean }) {
  if (cell.kind === "closed") return <td className="border bg-gray-100" />;
  if (cell.kind === "free") return <FreeCell column={column} startMin={cell.startMin} canCreate={canCreate} />;
  return <ItemCell cell={cell} column={column} />;
}

export function DayTable({ cal, grid, href, canCreate }: { cal: Cal; grid: Grid; href: Href; canCreate: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-collapse text-xs">
        <thead>
          <tr>
            <th className="w-14 border p-1" />
            {cal.columns.map((c) => (<ColumnHead key={c.key} cal={cal} column={c} href={href} />))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((m, r) => (
            <tr key={m} className="h-8">
              <th scope="row" className="border p-1 text-right font-normal">{minutesToTime(m)}</th>
              {grid.cells[r].map((cell, ci) => (cell === null ? null : <GridCell key={cal.columns[ci].key} cell={cell} column={cal.columns[ci]} canCreate={canCreate} />))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
