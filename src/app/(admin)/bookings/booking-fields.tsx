import { utcToLocalInput } from "@/shared/utils/time";

const field = "rounded border px-2 py-1 text-sm";

type Booking = { courtId: string; startAt: Date; endAt: Date; totalAmount: { toString(): string }; notes: string | null };

export function BookingFields({ courts, timezone, booking, defaults }: { courts: { id: string; name: string }[]; timezone: string; booking?: Booking; defaults?: { courtId?: string; date?: string; time?: string } }) {
  const local = booking ? utcToLocalInput(booking.startAt, timezone) : `${defaults?.date ?? ""}T${defaults?.time ?? ""}`;
  const minutes = booking ? (booking.endAt.getTime() - booking.startAt.getTime()) / 60_000 : 60;
  return (
    <>
      <label className="flex flex-col gap-1 text-sm">Quadra
        <select name="courtId" required defaultValue={booking?.courtId ?? defaults?.courtId} className={field}>
          {courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
        </select>
      </label>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1 text-sm">Data
          <input type="date" name="date" required defaultValue={local.slice(0, 10) || undefined} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Início
          <input type="time" name="time" required defaultValue={local.slice(11, 16) || undefined} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Duração (min)
          <input type="number" name="durationMinutes" required min={15} step={15} defaultValue={minutes} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Valor (R$, vazio calcula)
          <input name="totalAmount" inputMode="decimal" defaultValue={booking ? booking.totalAmount.toString() : ""} className={field} />
        </label>
      </div>
      <label className="flex flex-col gap-1 text-sm">Observações
        <textarea name="notes" rows={2} maxLength={1000} defaultValue={booking?.notes ?? ""} className={field} />
      </label>
    </>
  );
}
