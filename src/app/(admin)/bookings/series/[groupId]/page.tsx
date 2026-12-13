import { PendingLink } from "@/components/pending-link";
import { notFound, redirect } from "next/navigation";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { listSeries } from "@/modules/bookings/service";
import { AppError } from "@/shared/errors/app-error";
import { parseId } from "@/shared/utils/ids";
import { utcToLocalInput } from "@/shared/utils/time";
import { brl } from "@/shared/utils/money";
import { Toast } from "@/components/toast";
import { dateTimeFormatter } from "../../../page-helpers";
import { STATUS_LABEL } from "../../error-messages";
import { decodeSkipped, skippedLine } from "@/shared/utils/recurrence-labels";

export default async function SeriesPage({ params, searchParams }: { params: Promise<{ groupId: string }>; searchParams: Promise<Record<string, string>> }) {
  const auth = await pageAuth();
  if (!auth.permissions.has("bookings.view")) redirect("/");
  const ctx = requirePermission(auth, "bookings.view");
  const groupId = parseId((await params).groupId);
  const q = await searchParams;
  const bookings = await listSeries(ctx, groupId).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const tz = ctx.timezone ?? "America/Sao_Paulo";
  const fmt = dateTimeFormatter(tz);
  const first = bookings[0];
  const firstDate = utcToLocalInput(first.startAt, tz).slice(0, 10);
  const nth = Math.ceil(Number(firstDate.slice(8)) / 7);
  const weekday = new Date(`${firstDate}T00:00:00Z`).getUTCDay();
  const skipped = decodeSkipped(q.skipped);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h1>Reservas recorrentes · {first.customer.name}</h1>
        <p className="text-sm text-muted-foreground">{first.court.name} · {first.customer.phone} · {bookings.length} {bookings.length === 1 ? "reserva" : "reservas"}</p>
        {q.ok === "created" && <Toast kind="success">{`${bookings.length} ${bookings.length === 1 ? "reserva criada" : "reservas criadas"}.`}</Toast>}
      </header>

      {skipped.length > 0 && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900" aria-label="Datas não reservadas">
          <h2 className="mb-1 text-base">{skipped.length === 1 ? "1 data não foi reservada" : `${skipped.length} datas não foram reservadas`}</h2>
          <ul className="list-disc pl-5">
            {skipped.map((s) => (<li key={`${s.key}${s.reason}`}>{skippedLine(s.key, s.reason, nth, weekday)}</li>))}
          </ul>
        </section>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr><th>Início</th><th>Valor</th><th>Status</th></tr></thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <td><PendingLink href={`/bookings/${b.id}`} className="underline">{fmt(b.startAt)}</PendingLink></td>
                <td>{brl(b.totalAmount)}</td>
                <td><span className={`pill pill-${b.status.toLowerCase()}`}>{STATUS_LABEL[b.status]}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <PendingLink href="/bookings" className="tab self-start">‹ Todas as reservas</PendingLink>
    </div>
  );
}
