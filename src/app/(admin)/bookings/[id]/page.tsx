import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { getBooking } from "@/modules/bookings/service";
import { listCourts } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { parseId } from "@/shared/utils/ids";
import { cancelBookingAction, setStatusAction, updateBookingAction } from "../actions";
import { BookingFields } from "../booking-fields";
import { BOOKING_ERRORS, STATUS_LABEL } from "../error-messages";

const MESSAGES: Record<string, string> = { created: "Reserva criada.", updated: "Reserva atualizada.", cancelled: "Reserva cancelada.", status: "Status atualizado." };
const EVENTS: Record<string, string> = { CREATED: "Criada", UPDATED: "Alterada", CANCELLED: "Cancelada", STATUS_CHANGED: "Status alterado" };
const field = "rounded border px-2 py-1 text-sm";

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("bookings.view")) redirect("/");
  const ctx = requirePermission(auth, "bookings.view");
  const id = parseId((await params).id);
  const booking = await getBooking(ctx, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const q = await searchParams;
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const can = (c: Parameters<typeof auth.permissions.has>[0]) => auth.permissions.has(c);
  const courts = (await listCourts(ctx)).filter((c) => c.status === "ACTIVE" || c.id === booking.courtId);
  const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });
  const started = booking.startAt <= new Date();
  const open = booking.status === "CONFIRMED";

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Reserva · {booking.customer.name}</h1>
        <p className="text-sm">{booking.court.name} · {fmt(booking.startAt)} a {fmt(booking.endAt)} · R$ {booking.totalAmount.toString()}</p>
        <p className="text-sm">Status: {STATUS_LABEL[booking.status]}{booking.cancelledLate ? " (cancelamento tardio)" : ""} · {booking.customer.phone}</p>
        {booking.cancellationReason && <p className="text-sm">Motivo: {booking.cancellationReason}</p>}
        {q.ok && <p className="text-sm text-green-700">{MESSAGES[q.ok] ?? "Feito."}</p>}
        {q.error && <p role="alert" className="text-sm text-red-700">{BOOKING_ERRORS[q.error] ?? "Não foi possível concluir."}</p>}
      </header>

      {open && can("bookings.update") && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Editar</h2>
          <form action={updateBookingAction} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={booking.id} />
            <BookingFields courts={courts} timezone={tz} booking={booking} />
            <Button type="submit" className="self-start">Salvar</Button>
          </form>
        </section>
      )}

      {can("bookings.update") && started && booking.status !== "CANCELLED" && (
        <section className="flex gap-2">
          {(["COMPLETED", "NO_SHOW"] as const).filter((s) => s !== booking.status).map((s) => (
            <form key={s} action={setStatusAction}>
              <input type="hidden" name="id" value={booking.id} />
              <input type="hidden" name="status" value={s} />
              <Button type="submit" variant="outline" size="sm">Marcar como {STATUS_LABEL[s].toLowerCase()}</Button>
            </form>
          ))}
        </section>
      )}

      {open && can("bookings.cancel") && (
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
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-medium">Histórico</h2>
        <ul className="text-sm">
          {booking.events.map((e) => (<li key={e.id}>{fmt(e.createdAt)} · {EVENTS[e.type] ?? e.type}</li>))}
        </ul>
      </section>
    </div>
  );
}
