import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppError } from "@/shared/errors/app-error";
import { getPublicInfo, getPublicSlots } from "@/modules/public-booking/service";
import { addDays, isLocalDate, localDateOf } from "@/shared/utils/time";
import { createPublicBookingAction } from "./actions";

const ERRORS: Record<string, string> = {
  CONFLICT: "Esse horário acabou de ser reservado ou atingiu o limite de reservas ativas deste telefone. Escolha outro.",
  VALIDATION_ERROR: "Confira os dados: nome, celular com DDD e o aceite da política de privacidade.",
  RATE_LIMITED: "Muitas tentativas. Aguarde um pouco e tente de novo.",
};
const field = "rounded border px-3 py-2";

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const host = (await headers()).get("host");
  const q = await searchParams;
  let info: Awaited<ReturnType<typeof getPublicInfo>>;
  try {
    info = await getPublicInfo(host);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    if (e.status === 404) notFound();
    return <main className="mx-auto max-w-xl p-6"><p>Agendamento indisponível no momento.</p></main>;
  }

  const tz = info.tenant.timezone;
  const court = info.courts.find((c) => c.id === q.courtId);
  const today = localDateOf(new Date(), tz);
  const date = q.date && isLocalDate(q.date) ? q.date : today;
  const slots = court ? (await getPublicSlots(host, court.id, date)).slots : [];
  const time = (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const chosen = court && q.startAt ? slots.find((s) => s.startAt.toISOString() === q.startAt && s.status === "AVAILABLE") : undefined;
  const color = info.settings.primaryColor;

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 p-6">
      <header className="flex items-center gap-3 border-b-4 pb-3" style={{ borderColor: color }}>
        {info.tenant.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.tenant.logoUrl} alt="" className="h-12 w-auto rounded" />
        )}
        <div>
          <h1 className="text-2xl font-semibold">{info.tenant.name}</h1>
          {info.tenant.address && <p className="text-sm">{info.tenant.address}</p>}
        </div>
      </header>
      {info.settings.description && <p className="text-sm">{info.settings.description}</p>}
      {q.error && <p role="alert" className="text-sm text-red-700">{ERRORS[q.error] ?? "Não foi possível concluir."}</p>}

      {!court && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">1. Escolha a quadra</h2>
          {info.courts.length === 0 && <p className="text-sm">Nenhuma quadra disponível.</p>}
          <ul className="flex flex-col gap-3">
            {info.courts.map((c) => (
              <li key={c.id}>
                <Link href={`/book?courtId=${c.id}`} className="flex gap-3 rounded border p-3">
                  {c.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.imageUrl} alt="" className="h-16 w-24 rounded object-cover" />
                  )}
                  <span className="flex flex-col">
                    <span className="font-medium underline">{c.name}</span>
                    <span className="text-sm">{c.sportType} · R$ {c.hourlyPrice.toString()}/h · {c.defaultDurationMinutes} min</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {court && !chosen && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">2. Escolha dia e horário · {court.name}</h2>
          <form method="get" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="courtId" value={court.id} />
            <label className="flex flex-col text-sm">Dia
              <input type="date" name="date" min={today} defaultValue={date} className={field} />
            </label>
            <button type="submit" className="rounded border px-3 py-2 text-sm">Ver horários</button>
          </form>
          <nav className="flex gap-4 text-sm">
            {date > today && <Link href={`/book?courtId=${court.id}&date=${addDays(date, -1)}`} className="underline">Dia anterior</Link>}
            <Link href={`/book?courtId=${court.id}&date=${addDays(date, 1)}`} className="underline">Próximo dia</Link>
            <Link href="/book" className="underline">Trocar quadra</Link>
          </nav>
          {slots.filter((s) => s.status === "AVAILABLE").length === 0 && <p className="text-sm">Sem horários livres neste dia.</p>}
          <ul className="flex flex-wrap gap-2">
            {slots.filter((s) => s.status === "AVAILABLE").map((s) => (
              <li key={s.startAt.toISOString()}>
                <Link href={`/book?courtId=${court.id}&date=${date}&startAt=${encodeURIComponent(s.startAt.toISOString())}`} className="block rounded border px-3 py-2 text-sm" style={{ borderColor: color }}>
                  {time(s.startAt)} · R$ {s.price}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {court && chosen && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">3. Seus dados</h2>
          <p className="text-sm">{court.name} · {date.split("-").reverse().join("/")} das {time(chosen.startAt)} às {time(chosen.endAt)} · R$ {chosen.price}</p>
          <form action={createPublicBookingAction} className="flex flex-col gap-3">
            <input type="hidden" name="courtId" value={court.id} />
            <input type="hidden" name="date" value={date} />
            <input type="hidden" name="startAt" value={chosen.startAt.toISOString()} />
            <label className="flex flex-col gap-1 text-sm">Nome
              <input name="name" required minLength={2} autoComplete="name" className={field} />
            </label>
            <label className="flex flex-col gap-1 text-sm">Celular com DDD
              <input name="phone" required inputMode="tel" autoComplete="tel" placeholder="(68) 99999-9999" className={field} />
            </label>
            <label className="flex flex-col gap-1 text-sm">E-mail (opcional)
              <input name="email" type="email" autoComplete="email" className={field} />
            </label>
            {info.settings.cancellationPolicy && (
              <p className="rounded bg-gray-50 p-2 text-xs">Cancelamento: {info.settings.cancellationPolicy} Aviso mínimo: {info.settings.cancellationNoticeHours} h.</p>
            )}
            {info.settings.privacyPolicy && (
              <details className="text-xs"><summary>Política de privacidade</summary><p className="whitespace-pre-line pt-1">{info.settings.privacyPolicy}</p></details>
            )}
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="consent" required className="mt-1" />
              Concordo com o uso dos meus dados para esta reserva.
            </label>
            <button type="submit" className="self-start rounded px-4 py-2 text-white" style={{ backgroundColor: color }}>Confirmar reserva</button>
            <Link href={`/book?courtId=${court.id}&date=${date}`} className="text-sm underline">Voltar aos horários</Link>
          </form>
        </section>
      )}
    </main>
  );
}
