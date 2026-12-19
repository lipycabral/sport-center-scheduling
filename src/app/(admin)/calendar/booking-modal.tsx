import { RecurrenceFields } from "@/components/recurrence-fields";
import { SubmitButton } from "@/components/submit-button";
import { createBookingAction } from "../bookings/actions";
import { CustomerPicker } from "./customer-picker";

type Court = { id: string; name: string; defaultDurationMinutes: number };
type Prefill = { courtId?: string; date?: string; time?: string };

const DURATIONS = Array.from({ length: 8 }, (_, i) => (i + 1) * 30);
const label = (m: number) => (m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60) ? `${Math.floor(m / 60)} h ` : ""}${m % 60} min`);

export function BookingModal({ courts, prefill }: { courts: Court[]; prefill: Prefill }) {
  const auto = prefill.date && prefill.time ? { "data-auto": "", "data-date": prefill.date, "data-time": prefill.time, "data-court": prefill.courtId ?? courts[0].id } : {};
  return (
    <dialog data-booking-dialog className="modal" data-durations={JSON.stringify(Object.fromEntries(courts.map((c) => [c.id, c.defaultDurationMinutes])))} {...auto}>
      <form action={createBookingAction} data-booking-form className="flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Nova reserva</h2>
            <p data-when className="text-sm font-semibold text-primary" />
          </div>
          <button type="button" data-modal-close aria-label="Fechar" className="text-2xl leading-none text-muted-foreground">×</button>
        </div>
        <input type="hidden" name="date" />
        <input type="hidden" name="time" />
        <div className="flex flex-wrap gap-3">
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">Quadra
            <select name="courtId" required>
              {courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">Duração
            <select name="durationMinutes" required defaultValue={60}>
              {DURATIONS.map((m) => (<option key={m} value={m}>{label(m)}</option>))}
            </select>
          </label>
        </div>
        <CustomerPicker />
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-col gap-1 text-sm">Valor (R$, vazio calcula)
            <input name="totalAmount" data-mask="money" placeholder="0,00" inputMode="decimal" className="max-w-48" />
          </label>
          <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">Observações
            <input name="notes" maxLength={1000} />
          </label>
        </div>
        <RecurrenceFields />
        <div className="flex justify-end gap-2">
          <button type="button" data-modal-close className="confirm-no">Cancelar</button>
          <SubmitButton>Criar reserva</SubmitButton>
        </div>
      </form>
    </dialog>
  );
}
