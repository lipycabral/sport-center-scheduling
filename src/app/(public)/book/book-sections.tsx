import { PendingLink } from "@/components/pending-link";
import { PUBLIC_MAX_REPEATS } from "@/modules/public-booking/limits";
import { recurrenceQuery, recurrenceSummary, type Recurrence } from "@/shared/utils/recurrence-labels";
import { RecurrencePicker } from "./recurrence-picker";
import type { getPublicInfo, getPublicSlots } from "@/modules/public-booking/service";
import { brl } from "@/shared/utils/money";
import { addDays } from "@/shared/utils/time";
import { createPublicBookingAction } from "./actions";
import { DayPicker } from "./day-picker";
import { SubmitButton } from "@/components/submit-button";

const field = "";
const STEPS = ["Quadra", "Horário", "Seus dados"];

export function Steps({ current, color }: { current: 1 | 2 | 3; color: string }) {
  return (
    <ol className="flex items-center gap-2 text-xs font-semibold text-muted-foreground" aria-label="Etapas">
      {STEPS.map((label, i) => (
        <li key={label} className={`flex items-center gap-2 ${i + 1 === current ? "text-foreground" : ""}`} aria-current={i + 1 === current ? "step" : undefined}>
          <span className={`grid size-6 place-items-center rounded-full ${i + 1 <= current ? "text-white" : "bg-secondary"}`} style={i + 1 <= current ? { backgroundColor: color } : undefined}>{i + 1}</span>
          {label}
          {i < STEPS.length - 1 && <span className="h-px w-6 bg-border" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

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
      <Steps current={1} color={info.settings.primaryColor} />
      <h2 className="text-2xl font-bold">Escolha a quadra</h2>
      {info.courts.length === 0 && <div className="empty"><strong>Nenhuma quadra disponível</strong><span className="text-sm">Volte mais tarde.</span></div>}
      <ul className="flex flex-col gap-3">
        {info.courts.map((c) => (
          <li key={c.id}>
            <PendingLink href={`/book?courtId=${c.id}`} className="card court-card">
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
              <span className="pr-2 text-right"><strong className="block text-lg">{brl(c.hourlyPrice)}</strong><span className="text-xs text-muted-foreground">por hora</span></span>
            </PendingLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SlotPicker({ court, slots, date, today, color, time, recurrence }: { court: Court; slots: Slots; date: string; today: string; color: string; time: Time; recurrence: Recurrence | null }) {
  return (
    <section className="flex flex-col gap-3">
      <Steps current={2} color={color} />
      <h2 className="text-2xl font-bold">Escolha dia e horário</h2>
      <p className="text-sm font-medium text-muted-foreground">{court.name}</p>
      <RecurrencePicker date={date} value={recurrence} max={PUBLIC_MAX_REPEATS} />
      <DayPicker key={date} courtId={court.id} date={date} today={today} extra={recurrenceQuery(recurrence)} prev={date > today ? addDays(date, -1) : null} next={addDays(date, 1)}>
      {slots.filter((s) => s.status === "AVAILABLE").length === 0 && <div className="empty"><strong>Sem horários livres neste dia</strong><span className="text-sm">Tente outro dia.</span></div>}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {slots.filter((s) => s.status === "AVAILABLE").map((s) => (
          <li key={s.startAt.toISOString()}>
            <PendingLink href={`/book?courtId=${court.id}&date=${date}&startAt=${encodeURIComponent(s.startAt.toISOString())}${recurrenceQuery(recurrence)}`} className="chip block !rounded-lg text-center" style={{ borderColor: color }}>
              <strong className="block text-base">{time(s.startAt)}</strong>
              <span className="text-xs font-medium text-muted-foreground">{brl(s.price)}</span>
            </PendingLink>
          </li>
        ))}
      </ul>
      </DayPicker>
      <PendingLink href="/book" className="tab self-start">Trocar quadra</PendingLink>
    </section>
  );
}

export function DetailsForm({ info, court, chosen, date, color, time, recurrence }: { info: Info; court: Court; chosen: Slots[number]; date: string; color: string; time: Time; recurrence: Recurrence | null }) {
  return (
    <section className="flex flex-col gap-3">
      <Steps current={3} color={color} />
      <h2 className="text-2xl font-bold">Seus dados</h2>
      <p className="text-sm font-medium text-muted-foreground">{court.name} · {date.split("-").reverse().join("/")} das {time(chosen.startAt)} às {time(chosen.endAt)} · {brl(chosen.price)}</p>
      <form action={createPublicBookingAction} className="card flex flex-col gap-4 p-5 sm:p-6">
        <input type="hidden" name="courtId" value={court.id} />
        <input type="hidden" name="date" value={date} />
        <input type="hidden" name="startAt" value={chosen.startAt.toISOString()} />
        <label className="flex flex-col gap-1 text-sm font-medium">Nome
          <input name="name" required minLength={2} autoComplete="name" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">Celular com DDD
          <input name="phone" data-mask="phone" maxLength={15} required inputMode="tel" autoComplete="tel" placeholder="(68) 99999-9999" className={field} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">E-mail (opcional)
          <input name="email" type="email" autoComplete="email" className={field} />
        </label>
        {recurrence && (
          <>
            <input type="hidden" name="recurrence" value={recurrence.frequency} />
            <input type="hidden" name="repeats" value={recurrence.repeats} />
            <p className="rounded-xl bg-muted p-3 text-sm"><strong>Reserva recorrente.</strong> {recurrenceSummary(recurrence.frequency, recurrence.repeats, date, time(chosen.startAt))}</p>
          </>
        )}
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
        <PendingLink href={`/book?courtId=${court.id}&date=${date}${recurrenceQuery(recurrence)}`} className="text-sm font-medium text-primary hover:underline">‹ Voltar aos horários</PendingLink>
      </form>
    </section>
  );
}
