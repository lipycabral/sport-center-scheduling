import Link from "next/link";
import type { getPublicInfo, getPublicSlots } from "@/modules/public-booking/service";
import { addDays } from "@/shared/utils/time";
import { createPublicBookingAction } from "./actions";
import { SubmitButton } from "@/components/submit-button";

const field = "";

type Info = Awaited<ReturnType<typeof getPublicInfo>>;
type Slots = Awaited<ReturnType<typeof getPublicSlots>>["slots"];
type Court = Info["courts"][number];
type Time = (d: Date) => string;

export function Header({ info, color }: { info: Info; color: string }) {
  return (
    <header className="mb-8 py-12 text-white sm:py-16" style={{ background: `linear-gradient(135deg, ${color}, color-mix(in oklch, ${color} 55%, black))` }}>
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 sm:px-6">
        {info.tenant.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={info.tenant.logoUrl} alt="" className="size-16 rounded-2xl bg-white object-contain p-1" />
        )}
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-6xl">{info.tenant.name}</h1>
        {info.tenant.address && <p className="text-base text-white/85">{info.tenant.address}</p>}
        {info.settings.description && <p className="max-w-xl text-base text-white/85">{info.settings.description}</p>}
      </div>
    </header>
  );
}

export function CourtList({ info }: { info: Info }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-2xl font-bold">1. Escolha a quadra</h2>
      {info.courts.length === 0 && <p className="text-sm">Nenhuma quadra disponível.</p>}
      <ul className="flex flex-col gap-3">
        {info.courts.map((c) => (
          <li key={c.id}>
            <Link href={`/book?courtId=${c.id}`} className="card court-card">
              {c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.imageUrl} alt="" className="h-20 w-20 rounded-xl object-cover sm:w-28" />
              ) : (
                <span className="grid h-20 w-20 shrink-0 place-items-center sm:w-28 rounded-xl bg-primary/10 text-3xl font-extrabold uppercase text-primary" aria-hidden>{c.sportType.slice(0, 1)}</span>
              )}
              <span className="flex flex-1 flex-col">
                <span className="text-lg font-bold">{c.name}</span>
                <span className="text-sm text-muted-foreground">{c.sportType} · {c.defaultDurationMinutes} min</span>
              </span>
              <span className="pr-2 text-right"><strong className="block text-lg">R$ {c.hourlyPrice.toString()}</strong><span className="text-xs text-muted-foreground">por hora</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SlotPicker({ court, slots, date, today, color, time }: { court: Court; slots: Slots; date: string; today: string; color: string; time: Time }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-2xl font-bold">2. Escolha dia e horário · {court.name}</h2>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="courtId" value={court.id} />
        <label className="flex flex-col text-sm">Dia
          <input type="date" name="date" min={today} defaultValue={date} className={field} />
        </label>
        <SubmitButton variant="outline" className="h-11" pendingText="Buscando...">Ver horários</SubmitButton>
      </form>
      <nav className="flex flex-wrap gap-4 text-sm font-medium">
        {date > today && <Link href={`/book?courtId=${court.id}&date=${addDays(date, -1)}`} className="underline">Dia anterior</Link>}
        <Link href={`/book?courtId=${court.id}&date=${addDays(date, 1)}`} className="underline">Próximo dia</Link>
        <Link href="/book" className="underline">Trocar quadra</Link>
      </nav>
      {slots.filter((s) => s.status === "AVAILABLE").length === 0 && <p className="text-sm">Sem horários livres neste dia.</p>}
      <ul className="flex flex-wrap gap-2">
        {slots.filter((s) => s.status === "AVAILABLE").map((s) => (
          <li key={s.startAt.toISOString()}>
            <Link href={`/book?courtId=${court.id}&date=${date}&startAt=${encodeURIComponent(s.startAt.toISOString())}`} className="chip" style={{ borderColor: color }}>
              {time(s.startAt)} · R$ {s.price}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DetailsForm({ info, court, chosen, date, color, time }: { info: Info; court: Court; chosen: Slots[number]; date: string; color: string; time: Time }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-2xl font-bold">3. Seus dados</h2>
      <p className="text-sm font-medium text-muted-foreground">{court.name} · {date.split("-").reverse().join("/")} das {time(chosen.startAt)} às {time(chosen.endAt)} · R$ {chosen.price}</p>
      <form action={createPublicBookingAction} className="card flex flex-col gap-4 p-5 sm:p-6">
        <input type="hidden" name="courtId" value={court.id} />
        <input type="hidden" name="date" value={date} />
        <input type="hidden" name="startAt" value={chosen.startAt.toISOString()} />
        <label className="flex flex-col gap-1 text-sm">Nome
          <input name="name" required minLength={2} autoComplete="name" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">Celular com DDD
          <input name="phone" data-mask="phone" maxLength={15} required inputMode="tel" autoComplete="tel" placeholder="(68) 99999-9999" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm">E-mail (opcional)
          <input name="email" type="email" autoComplete="email" className={field} />
        </label>
        {info.settings.cancellationPolicy && (
          <p className="rounded-xl bg-muted p-3 text-xs">Cancelamento: {info.settings.cancellationPolicy} Aviso mínimo: {info.settings.cancellationNoticeHours} h.</p>
        )}
        {info.settings.privacyPolicy && (
          <details className="text-xs"><summary>Política de privacidade</summary><p className="whitespace-pre-line pt-1">{info.settings.privacyPolicy}</p></details>
        )}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="consent" required className="mt-1" />
          Concordo com o uso dos meus dados para esta reserva.
        </label>
        <SubmitButton size="lg" className="self-start px-8 font-bold text-white hover:opacity-90" style={{ backgroundColor: color }} pendingText="Confirmando reserva...">Confirmar reserva</SubmitButton>
        <Link href={`/book?courtId=${court.id}&date=${date}`} className="text-sm underline">Voltar aos horários</Link>
      </form>
    </section>
  );
}
