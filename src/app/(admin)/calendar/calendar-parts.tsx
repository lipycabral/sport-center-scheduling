import { GetForm } from "@/components/get-form";
import { PendingLink } from "@/components/pending-link";
import type { buildGrid } from "@/modules/calendar/grid";
import type { getCalendar } from "@/modules/calendar/service";
import { minutesToTime, weekdayOf } from "@/shared/utils/time";
import { STATUS_LABEL } from "../bookings/error-messages";
import { SubmitButton } from "@/components/submit-button";

export const VIEWS = { day: "Dia", week: "Semana", month: "Mês" } as const;
const BLOCK_REASON: Record<string, string> = { MAINTENANCE: "Manutenção", PRIVATE_EVENT: "Evento particular", UNAVAILABLE: "Indisponível", INTERNAL_USE: "Uso interno" };
const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: "bg-blue-50 border-l-4 border-l-blue-500 text-blue-900",
  COMPLETED: "bg-green-50 border-l-4 border-l-green-500 text-green-900",
  NO_SHOW: "bg-amber-50 border-l-4 border-l-amber-500 text-amber-900",
  CANCELLED: "bg-red-50 border-l-4 border-l-red-400 text-red-900 line-through",
};
const field = "";
const WEEKDAY = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const brDate = (d: string) => d.split("-").reverse().join("/");

export type Cal = Awaited<ReturnType<typeof getCalendar>>;
type Grid = ReturnType<typeof buildGrid>;
export type Href = (over: Record<string, string | undefined>) => string;
type Query = Record<string, string>;
type Cell = NonNullable<Grid["cells"][number][number]>;

export function ViewTabs({ cal, href }: { cal: Cal; href: Href }) {
  return (
    <nav className="flex gap-1 rounded-xl bg-secondary p-1">
      {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((v) => (
        <PendingLink key={v} href={href({ view: v })} className="tab" aria-current={cal.view === v ? "page" : undefined}>{VIEWS[v]}</PendingLink>
      ))}
    </nav>
  );
}

export function Pager({ title, prev, next, href }: { title: string; prev: string; next: string; href: Href }) {
  return (
    <nav className="flex flex-wrap items-center gap-2">
      <PendingLink href={href({ date: prev })} className="tab" aria-label="Anterior">‹</PendingLink>
      <strong className="min-w-28 text-center text-base">{title}</strong>
      <PendingLink href={href({ date: next })} className="tab" aria-label="Próximo">›</PendingLink>
      <PendingLink href={href({ date: undefined })} className="tab">Hoje</PendingLink>
    </nav>
  );
}

export function Filters({ cal, q }: { cal: Cal; q: Query }) {
  return (
    <GetForm className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="view" value={cal.view} />
      <input type="hidden" name="date" value={cal.date} />
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Quadra
        <select key={q.courtId ?? ""} name="courtId" defaultValue={q.courtId ?? ""} className={field}>
          {cal.view !== "week" && <option value="">Todas</option>}
          {cal.courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Status
        <select key={q.status ?? ""} name="status" defaultValue={q.status ?? ""} className={field}>
          <option value="">Ativas</option>
          {Object.entries(STATUS_LABEL).map(([v, l]) => (<option key={v} value={v}>{l}</option>))}
        </select>
      </label>
      <SubmitButton variant="outline" pendingText="Filtrando...">Filtrar</SubmitButton>
    </GetForm>
  );
}

export function MonthGrid({ cal, href }: { cal: Cal; href: Href }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {cal.days.map((d) => (
        <PendingLink key={d.date} href={href({ view: "day", date: d.date })} className="card flex flex-col gap-1 p-3 text-sm transition hover:-translate-y-0.5 hover:shadow-lg">
          <span className="text-base font-bold">{d.date.slice(8)}/{d.date.slice(5, 7)}</span>
          <span>{d.stats.bookings} reserva(s)</span>
          <span>Ocupação {Math.round(d.stats.occupancy * 100)}%</span>
          <span className="text-xs">{(d.stats.freeMinutes / 60).toFixed(1).replace(".", ",")} h livres</span>
        </PendingLink>
      ))}
    </div>
  );
}

function ColumnHead({ cal, column, href }: { cal: Cal; column: Cal["columns"][number]; href: Href }) {
  const target = cal.view === "week" ? href({ view: "day", date: column.date }) : `/courts/${column.courtId}`;
  const text = cal.view === "week" ? `${WEEKDAY[weekdayOf(column.date)]} ${brDate(column.date).slice(0, 5)}` : column.label;
  return (
    <th className="border bg-secondary/50 p-2 text-center">
      <PendingLink href={target} className="block truncate hover:text-primary" title={column.label}>{text}</PendingLink>
    </th>
  );
}

function FreeCell({ column, startMin, canCreate }: { column: Cal["columns"][number]; startMin: number; canCreate: boolean }) {
  return (
    <td className="border p-0">
      {canCreate ? (
        <button type="button" data-new-booking data-court={column.courtId} data-date={column.date} data-time={minutesToTime(startMin)} className="block h-full min-h-8 w-full hover:bg-primary/10" aria-label={`Reservar ${column.label} ${minutesToTime(startMin)}`} />
      ) : null}
    </td>
  );
}

function ItemCell({ cell, column }: { cell: Extract<Cell, { kind: "item" }>; column: Cal["columns"][number] }) {
  const { item } = cell;
  const style = item.kind === "block" ? "border-amber-400 bg-amber-100" : STATUS_STYLE[item.status ?? "CONFIRMED"];
  return (
    <td rowSpan={cell.rowSpan} className={`border p-1 align-top ${style}`}>
      {item.kind === "booking" ? (
        <PendingLink href={`/bookings/${item.id}`} className="block underline">{minutesToTime(item.startMin)} {item.label}</PendingLink>
      ) : (
        <PendingLink href={`/courts/${column.courtId}#blocks`} className="block">{BLOCK_REASON[item.label] ?? "Bloqueio"}</PendingLink>
      )}
    </td>
  );
}

function GridCell({ cell, column, canCreate }: { cell: Cell; column: Cal["columns"][number]; canCreate: boolean }) {
  if (cell.kind === "closed") return <td className="border bg-muted" />;
  if (cell.kind === "free") return <FreeCell column={column} startMin={cell.startMin} canCreate={canCreate} />;
  return <ItemCell cell={cell} column={column} />;
}

export function DayTable({ cal, grid, href, canCreate }: { cal: Cal; grid: Grid; href: Href; canCreate: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full table-fixed border-collapse text-xs" style={{ minWidth: `${56 + cal.columns.length * 130}px` }}>
        <thead>
          <tr>
            <th className="w-14 border p-1" />
            {cal.columns.map((c) => (<ColumnHead key={c.key} cal={cal} column={c} href={href} />))}
          </tr>
        </thead>
        <tbody>
          {grid.rows.map((m, r) => (
            <tr key={m} className="h-8">
              <th scope="row" className="border p-1 text-right font-normal text-muted-foreground">{minutesToTime(m)}</th>
              {grid.cells[r].map((cell, ci) => (cell === null ? null : <GridCell key={cal.columns[ci].key} cell={cell} column={cal.columns[ci]} canCreate={canCreate} />))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
