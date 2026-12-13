import { utcToLocalInput } from "@/shared/utils/time";

const field = "";

type Booking = { courtId: string; startAt: Date; endAt: Date; totalAmount: { toString(): string }; notes: string | null };

type Defaults = { courtId?: string; date?: string; time?: string };

function initialValues(timezone: string, booking?: Booking, defaults: Defaults = {}) {
  if (!booking) return { courtId: defaults.courtId, date: defaults.date, time: defaults.time, minutes: 60, amount: "", notes: "" };
  const local = utcToLocalInput(booking.startAt, timezone);
  return {
    courtId: booking.courtId,
    date: local.slice(0, 10),
    time: local.slice(11, 16),
    minutes: (booking.endAt.getTime() - booking.startAt.getTime()) / 60_000,
    amount: Number(booking.totalAmount).toFixed(2).replace(".", ","),
    notes: booking.notes ?? "",
  };
}

export function BookingFields({ courts, timezone, booking, defaults }: { courts: { id: string; name: string }[]; timezone: string; booking?: Booking; defaults?: Defaults }) {
  const v = initialValues(timezone, booking, defaults);
  return (
    <>
      <label className="flex flex-col gap-1 text-sm">Quadra
        <select name="courtId" required defaultValue={v.courtId} className={field}>
          {courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
        </select>
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">Data
          <input type="date" name="date" required defaultValue={v.date} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Início
          <input type="time" name="time" required defaultValue={v.time} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Duração (min)
          <input type="number" name="durationMinutes" required min={15} step={15} defaultValue={v.minutes} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Valor (R$, vazio calcula)
          <input name="totalAmount" data-mask="money" placeholder="0,00" inputMode="decimal" defaultValue={v.amount} className={field} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">Observações
        <textarea name="notes" rows={2} maxLength={1000} defaultValue={v.notes} className={field} />
      </label>
    </>
  );
}
