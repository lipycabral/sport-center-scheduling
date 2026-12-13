import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AppError } from "@/shared/errors/app-error";
import { getPublicInfo, getPublicSlots } from "@/modules/public-booking/service";
import { PUBLIC_MAX_REPEATS } from "@/modules/public-booking/limits";
import { parseRecurrence, type Recurrence } from "@/shared/utils/recurrence-labels";
import { isLocalDate, localDateOf } from "@/shared/utils/time";
import { CourtList, DetailsForm, Header, SlotPicker } from "./book-sections";
import { Toast } from "@/components/toast";

const ERRORS: Record<string, string> = {
  CONFLICT: "Esse horário acabou de ser reservado ou atingiu o limite de reservas ativas deste telefone. Escolha outro.",
  VALIDATION_ERROR: "Confira os dados: nome, celular com DDD e o aceite da política de privacidade.",
  RATE_LIMITED: "Muitas tentativas. Aguarde um pouco e tente de novo.",
};

type Info = Awaited<ReturnType<typeof getPublicInfo>>;

async function loadInfo(host: string | null): Promise<Info | null> {
  try {
    return await getPublicInfo(host);
  } catch (e) {
    if (!(e instanceof AppError)) throw e;
    if (e.status === 404) notFound();
    return null;
  }
}

const timeFormatter = (tz: string) => (d: Date) => d.toLocaleTimeString("pt-BR", { timeZone: tz, hour: "2-digit", minute: "2-digit" });

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const host = (await headers()).get("host");
  const q = await searchParams;
  const info = await loadInfo(host);
  if (!info) return <main className="mx-auto max-w-xl p-6"><div className="empty"><strong>Agendamento indisponível no momento</strong><span className="text-sm">Tente novamente mais tarde.</span></div></main>;

  const tz = info.tenant.timezone;
  const today = localDateOf(new Date(), tz);
  const date = q.date && isLocalDate(q.date) ? q.date : today;
  const court = info.courts.find((c) => c.id === q.courtId);
  const slots = court ? (await getPublicSlots(host, court.id, date)).slots : [];
  const color = info.settings.primaryColor;
  const view = { info, court, slots, date, today, color, time: timeFormatter(tz), chosen: chosenSlot(court, slots, q.startAt), recurrence: parseRecurrence(q, PUBLIC_MAX_REPEATS) };

  return (
    <main className="min-h-screen bg-white">
      <Header info={info} color={color} />
      <div className="mx-auto flex max-w-2xl flex-col gap-5 px-4 pb-16 sm:px-6">
        {q.error && <Toast kind="error">{ERRORS[q.error] ?? "Não foi possível concluir."}</Toast>}
        <Step {...view} />
      </div>
    </main>
  );
}

type Slots = Awaited<ReturnType<typeof getPublicSlots>>["slots"];
type StepProps = { info: Info; court: Info["courts"][number] | undefined; slots: Slots; chosen: Slots[number] | undefined; date: string; today: string; color: string; time: (d: Date) => string; recurrence: Recurrence | null };

const chosenSlot = (court: StepProps["court"], slots: Slots, startAt: string | undefined) =>
  court && startAt ? slots.find((s) => s.startAt.toISOString() === startAt && s.status === "AVAILABLE") : undefined;

function Step({ info, court, slots, chosen, date, today, color, time, recurrence }: StepProps) {
  if (!court) return <CourtList info={info} />;
  if (!chosen) return <SlotPicker court={court} slots={slots} date={date} today={today} color={color} time={time} recurrence={recurrence} />;
  return <DetailsForm info={info} court={court} chosen={chosen} date={date} color={color} time={time} recurrence={recurrence} />;
}
