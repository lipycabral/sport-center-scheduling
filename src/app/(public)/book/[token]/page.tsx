import { notFound } from "next/navigation";
import { AppError } from "@/shared/errors/app-error";
import { getPublicBookingByToken } from "@/modules/public-booking/service";
import { cancelPublicBookingAction } from "../actions";
import { Toast } from "@/components/toast";
import { WhatsappShare, shareLink } from "./share";
import { SubmitButton } from "@/components/submit-button";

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

  const share = await shareLink(booking, fmt);

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <h1 className="text-3xl font-extrabold tracking-tight">{booking.tenant.name}</h1>
      {q.ok === "created" && <Toast kind="success">Reserva confirmada! Guarde este link para consultar ou cancelar.</Toast>}
      {q.ok === "cancelled" && <Toast kind="success">Reserva cancelada.</Toast>}
      {q.error && <Toast kind="error">Não foi possível cancelar. O prazo pode ter passado.</Toast>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt>Cliente</dt><dd>{booking.customerName}</dd>
        <dt>Quadra</dt><dd>{booking.court}</dd>
        <dt>Início</dt><dd>{fmt(booking.startAt)}</dd>
        <dt>Fim</dt><dd>{fmt(booking.endAt)}</dd>
        <dt>Valor</dt><dd>R$ {booking.totalAmount}</dd>
        <dt>Status</dt><dd>{STATUS[booking.status]}</dd>
      </dl>
      {booking.status === "CONFIRMED" && <WhatsappShare href={share} />}
      {booking.canCancel ? (
        <form action={cancelPublicBookingAction} className="flex flex-col gap-2">
          <input type="hidden" name="token" value={booking.token} />
          <p className="text-xs">Cancelamento gratuito até {fmt(booking.cancellationDeadline)}.</p>
          <SubmitButton variant="destructive" className="self-start" pendingText="Cancelando..." data-confirm="Cancelar esta reserva? O horário volta a ficar livre." data-confirm-label="Cancelar reserva">Cancelar reserva</SubmitButton>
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
