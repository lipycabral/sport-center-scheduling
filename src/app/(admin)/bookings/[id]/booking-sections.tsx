import { Button } from "@/components/ui/button";
import type { getBooking } from "@/modules/bookings/service";
import type { listCourts } from "@/modules/courts/service";
import { cancelBookingAction, setStatusAction, updateBookingAction } from "../actions";
import { BookingFields } from "../booking-fields";
import { BOOKING_ERRORS, STATUS_LABEL } from "../error-messages";

const MESSAGES: Record<string, string> = { created: "Reserva criada.", updated: "Reserva atualizada.", cancelled: "Reserva cancelada.", status: "Status atualizado." };
const EVENTS: Record<string, string> = { CREATED: "Criada", UPDATED: "Alterada", CANCELLED: "Cancelada", STATUS_CHANGED: "Status alterado" };
const field = "rounded border px-2 py-1 text-sm";

type Booking = Awaited<ReturnType<typeof getBooking>>;
type Fmt = (d: Date) => string;

export function Header({ booking, q, fmt }: { booking: Booking; q: Record<string, string>; fmt: Fmt }) {
  return (
    <header className="flex flex-col gap-1">
      <h1 className="text-3xl font-extrabold tracking-tight">Reserva · {booking.customer.name}</h1>
      <p className="text-sm">{booking.court.name} · {fmt(booking.startAt)} a {fmt(booking.endAt)} · R$ {booking.totalAmount.toString()}</p>
      <p className="text-sm">Status: {STATUS_LABEL[booking.status]}{booking.cancelledLate ? " (cancelamento tardio)" : ""} · {booking.customer.phone}</p>
      {booking.cancellationReason && <p className="text-sm">Motivo: {booking.cancellationReason}</p>}
      {q.ok && <p className="text-sm text-green-700">{MESSAGES[q.ok] ?? "Feito."}</p>}
      {q.error && <p role="alert" className="text-sm text-red-700">{BOOKING_ERRORS[q.error] ?? "Não foi possível concluir."}</p>}
    </header>
  );
}

export function EditSection({ booking, courts, tz }: { booking: Booking; courts: Awaited<ReturnType<typeof listCourts>>; tz: string }) {
  return (
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Editar</h2>
        <form action={updateBookingAction} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={booking.id} />
          <BookingFields courts={courts} timezone={tz} booking={booking} />
          <Button type="submit" className="self-start">Salvar</Button>
        </form>
      </section>
  );
}

export function StatusButtons({ booking }: { booking: Booking }) {
  return (
      <section className="flex gap-2">
        {(["COMPLETED", "NO_SHOW"] as const).filter((s) => s !== booking.status).map((s) => (
          <form key={s} action={setStatusAction}>
            <input type="hidden" name="id" value={booking.id} />
            <input type="hidden" name="status" value={s} />
            <Button type="submit" variant="outline" size="sm">Marcar como {STATUS_LABEL[s].toLowerCase()}</Button>
          </form>
        ))}
      </section>
  );
}

export function CancelSection({ booking }: { booking: Booking }) {
  return (
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Cancelar reserva</h2>
        <form action={cancelBookingAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={booking.id} />
          <label className="flex flex-col text-xs">Motivo
            <input name="reason" required minLength={3} maxLength={300} className={field} />
          </label>
          <Button type="submit" variant="outline" size="sm">Cancelar reserva</Button>
        </form>
      </section>
  );
}

export function History({ booking, fmt }: { booking: Booking; fmt: Fmt }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-medium">Histórico</h2>
      <ul className="text-sm">
        {booking.events.map((e) => (<li key={e.id}>{fmt(e.createdAt)} · {EVENTS[e.type] ?? e.type}</li>))}
      </ul>
    </section>
  );
}
