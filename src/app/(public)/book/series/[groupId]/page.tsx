import { notFound } from "next/navigation";
import { PendingLink } from "@/components/pending-link";
import { Toast } from "@/components/toast";
import { getPublicSeries } from "@/modules/public-booking/service";
import { AppError } from "@/shared/errors/app-error";
import { brl } from "@/shared/utils/money";
import { decodeSkipped, skippedLine } from "@/shared/utils/recurrence-labels";
import { localDateOf, weekdayOf } from "@/shared/utils/time";

export const metadata = { robots: { index: false, follow: false } };

const STATUS: Record<string, string> = { CONFIRMED: "Confirmada", CANCELLED: "Cancelada", COMPLETED: "Concluída", NO_SHOW: "Não compareceu" };

export default async function SeriesPage({ params, searchParams }: { params: Promise<{ groupId: string }>; searchParams: Promise<Record<string, string>> }) {
  const { groupId } = await params;
  const q = await searchParams;
  const series = await getPublicSeries(groupId).catch((e) => {
    if (e instanceof AppError && (e.status === 404 || e.status === 403)) notFound();
    throw e;
  });
  const tz = series.tenant.timezone;
  const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });
  const firstDate = localDateOf(series.firstStartAt, tz);
  const nth = Math.ceil(Number(firstDate.slice(8)) / 7);
  const skipped = decodeSkipped(q.skipped);

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-4 sm:p-6">
      <p className="text-sm font-semibold text-muted-foreground">{series.tenant.name}</p>
      <h1>Suas reservas recorrentes</h1>
      {q.ok === "created" && <Toast kind="success">{`${series.bookings.length} ${series.bookings.length === 1 ? "reserva confirmada" : "reservas confirmadas"}! Guarde este link.`}</Toast>}
      <p className="text-sm text-muted-foreground">{series.customerName} · {series.court}</p>
      {skipped.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" aria-label="Datas não reservadas">
          <h2 className="mb-1 text-base">{skipped.length === 1 ? "1 data não foi reservada" : `${skipped.length} datas não foram reservadas`}</h2>
          <ul className="list-disc pl-5">
            {skipped.map((s) => (<li key={`${s.key}${s.reason}`}>{skippedLine(s.key, s.reason, nth, weekdayOf(firstDate))}</li>))}
          </ul>
        </section>
      )}
      <ul className="card divide-y">
        {series.bookings.map((b) => (
          <li key={b.token}>
            <PendingLink href={`/book/${b.token}`} className="flex items-center justify-between gap-3 p-4 text-sm hover:bg-muted">
              <span className="font-semibold">{fmt(b.startAt)}</span>
              <span>{brl(b.totalAmount)}</span>
              <span className={`pill pill-${b.status.toLowerCase()}`}>{STATUS[b.status]}</span>
            </PendingLink>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">Toque em uma data para ver ou cancelar essa reserva.</p>
    </main>
  );
}
