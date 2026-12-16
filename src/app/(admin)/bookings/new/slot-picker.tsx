import { PendingLink } from "@/components/pending-link";
import { CourtSelect } from "./court-select";
import { addDays, utcToLocalInput } from "@/shared/utils/time";

type Slot = { startAt: Date; status: string };
type Court = { id: string; name: string };

const brDate = (d: string) => d.split("-").reverse().join("/");
const link = (courtId: string, date: string) => `/bookings/new?${new URLSearchParams({ courtId, date })}`;

export function DayNav({ courts, courtId, date, today }: { courts: Court[]; courtId: string; date: string; today: string }) {
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div className="min-w-56 flex-1"><CourtSelect courts={courts} courtId={courtId} date={date} /></div>
      <div className="flex flex-col gap-1 text-sm">Data
        <nav className="flex items-center gap-2">
          <PendingLink href={link(courtId, addDays(date, -1))} className="tab" aria-label="Dia anterior">‹</PendingLink>
          <strong className="min-w-28 text-center text-base">{brDate(date)}</strong>
          <PendingLink href={link(courtId, addDays(date, 1))} className="tab" aria-label="Próximo dia">›</PendingLink>
          <PendingLink href={link(courtId, today)} className="tab">Hoje</PendingLink>
        </nav>
      </div>
    </div>
  );
}

export function SlotPicker({ slots, stepMinutes, timezone, selected }: { slots: Slot[]; stepMinutes: number; timezone: string; selected?: string }) {
  if (slots.length === 0) return <div className="empty"><strong>Fechado neste dia</strong><span className="text-sm">Escolha outro dia ou quadra.</span></div>;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm">Horários (clique para escolher; clique em horários vizinhos para reservar mais de um seguido)</span>
      <div data-slots data-step={stepMinutes} className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {slots.map((s) => {
          const time = utcToLocalInput(s.startAt, timezone).slice(11, 16);
          const free = s.status === "AVAILABLE";
          return (
            <button key={time} type="button" className="slot" data-time={time} disabled={!free} aria-pressed={free && time === selected} title={free ? undefined : "Indisponível"}>{time}</button>
          );
        })}
      </div>
      <p data-slots-summary className="text-sm text-muted-foreground" role="status" aria-live="polite">Nenhum horário selecionado.</p>
    </div>
  );
}
