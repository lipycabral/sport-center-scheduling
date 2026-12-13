import { notFound } from "next/navigation";
import { AppError } from "@/shared/errors/app-error";
import { getPublicBookingByToken } from "@/modules/public-booking/service";
import { cancelPublicBookingAction } from "../actions";

export const metadata = { robots: { index: false, follow: false } };

const STATUS: Record<string, string> = { CONFIRMED: "Confirmada", CANCELLED: "Cancelada", COMPLETED: "Concluída", NO_SHOW: "Não compareceu" };

export default async function BookingStatusPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<Record<string, string>> }) {
  const { token } = await params;
  const q = await searchParams;
  const booking = await getPublicBookingByToken(token).catch((e) => {
    if (e instanceof AppError && (e.status === 404 || e.status === 403)) notFound();
    throw e;
  });
  const tz = booking.tenant.timezone;
  const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <h1 className="text-3xl font-extrabold tracking-tight">{booking.tenant.name}</h1>
      {q.ok === "created" && <p className="text-sm text-green-700">Reserva confirmada! Guarde este link para consultar ou cancelar.</p>}
      {q.ok === "cancelled" && <p className="text-sm text-green-700">Reserva cancelada.</p>}
      {q.error && <p role="alert" className="text-sm text-red-700">Não foi possível cancelar. O prazo pode ter passado.</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt>Cliente</dt><dd>{booking.customerName}</dd>
        <dt>Quadra</dt><dd>{booking.court}</dd>
        <dt>Início</dt><dd>{fmt(booking.startAt)}</dd>
        <dt>Fim</dt><dd>{fmt(booking.endAt)}</dd>
        <dt>Valor</dt><dd>R$ {booking.totalAmount}</dd>
        <dt>Status</dt><dd>{STATUS[booking.status]}</dd>
      </dl>
      {booking.canCancel ? (
        <form action={cancelPublicBookingAction} className="flex flex-col gap-2">
          <input type="hidden" name="token" value={booking.token} />
          <p className="text-xs">Cancelamento gratuito até {fmt(booking.cancellationDeadline)}.</p>
          <button type="submit" className="h-11 self-start rounded-xl border border-red-300 bg-white px-5 text-sm font-semibold text-red-700 hover:bg-red-50">Cancelar reserva</button>
        </form>
      ) : (
        booking.status === "CONFIRMED" && (
          <p className="text-sm">O prazo de cancelamento terminou.{booking.tenant.phone ? ` Fale com o estabelecimento: ${booking.tenant.phone}.` : ""}</p>
        )
      )}
      {booking.tenant.cancellationPolicy && <p className="text-xs">{booking.tenant.cancellationPolicy}</p>}
    </main>
  );
}
