import type { getCourt, findBlockConflicts, listBlocks } from "@/modules/courts/service";
import { minutesToTime, utcToLocalInput } from "@/shared/utils/time";
import {
  createBlockAction,
  deleteCourtAction,
  removeBlockAction,
  saveScheduleAction,
  updateCourtAction,
  uploadCourtImageAction,
} from "./actions";
import { CourtFields } from "./court-form";
import { SubmitButton } from "@/components/submit-button";

export const DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const REASONS: Record<string, string> = {
  MAINTENANCE: "Manutenção",
  PRIVATE_EVENT: "Evento particular",
  UNAVAILABLE: "Indisponibilidade",
  INTERNAL_USE: "Uso interno",
};
const field = "";
const timeField = "!w-36";

type Court = Awaited<ReturnType<typeof getCourt>>;
type Can = (code: Parameters<ReadonlySet<string>["has"]>[0]) => boolean;

export function DetailsSection({ court, can }: { court: Court; can: Can }) {
  return (
    <section className="panel flex flex-col gap-3">
      <h2 className="">Dados da quadra</h2>
      {can("courts.update") ? (
        <form action={updateCourtAction} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={court.id} />
          <CourtFields court={court} />
          <SubmitButton className="self-start">Salvar</SubmitButton>
        </form>
      ) : (
        <p className="text-sm">{court.sportType} · R$ {court.hourlyPrice.toString()}/h · duração padrão {court.defaultDurationMinutes} min</p>
      )}
    </section>
  );
}

export function ImageSection({ court, can }: { court: Court; can: Can }) {
  return (
    <section className="panel flex flex-col gap-3">
      <h2>Foto da quadra</h2>
      <p className="text-sm text-muted-foreground">Aparece na página pública de agendamento. PNG, JPG ou WebP.</p>
      {court.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={court.imageUrl} alt={court.name} className="photo max-w-md" />
      ) : (
        <div className="photo-empty max-w-md" aria-hidden>{court.name.slice(0, 1).toUpperCase()}</div>
      )}
      {can("courts.update") && (
        <form action={uploadCourtImageAction} className="flex max-w-md flex-col gap-2 sm:flex-row sm:items-center">
          <input type="hidden" name="id" value={court.id} />
          <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="text-sm" />
          <SubmitButton variant="outline" pendingText="Enviando..." className="sm:shrink-0">Enviar</SubmitButton>
        </form>
      )}
    </section>
  );
}

export function ScheduleSection({ court, can }: { court: Court; can: Can }) {
  return (
    <section className="panel flex flex-col gap-3">
      <h2 className="">Horários de funcionamento</h2>
      <form action={saveScheduleAction} className="flex flex-col gap-2">
        <input type="hidden" name="id" value={court.id} />
        {court.schedules.map((s) => (
          <div key={s.dayOfWeek} className="flex flex-wrap items-center gap-3 border-b py-2 text-sm last:border-b-0">
            <label className="flex w-32 items-center gap-2 font-medium">
              <input type="checkbox" name={`available_${s.dayOfWeek}`} defaultChecked={s.isAvailable} disabled={!can("courts.update")} />
              {DAYS[s.dayOfWeek]}
            </label>
            <input type="time" name={`open_${s.dayOfWeek}`} defaultValue={minutesToTime(s.openingMinute)} disabled={!can("courts.update")} className={timeField} />
            <span>às</span>
            <input type="time" name={`close_${s.dayOfWeek}`} defaultValue={minutesToTime(s.closingMinute === 1440 ? 1439 : s.closingMinute)} disabled={!can("courts.update")} className={timeField} />
          </div>
        ))}
        {can("courts.update") && <SubmitButton className="self-start">Salvar horários</SubmitButton>}
      </form>
    </section>
  );
}

type Conflicts = Awaited<ReturnType<typeof findBlockConflicts>>;
type Blocks = Awaited<ReturnType<typeof listBlocks>>;
type Query = Record<string, string>;

export function BlocksSection({ court, blocks, conflicts, q, can, tz, fmt }: { court: Court; blocks: Blocks; conflicts: Conflicts; q: Query; can: Can; tz: string; fmt: (d: Date) => string }) {
  return (
    <section id="blocks" className="panel flex flex-col gap-3">
      <h2 className="">Bloqueios</h2>
      {blocks.length === 0 && <p className="text-sm">Nenhum bloqueio futuro.</p>}
      <ul className="flex flex-col gap-2">
        {blocks.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-2 rounded border p-2 text-sm">
            <span>{fmt(b.startAt)} até {fmt(b.endAt)} · {REASONS[b.reason]}{b.note ? ` · ${b.note}` : ""}</span>
            {can("blocks.manage") && (
              <form action={removeBlockAction}>
                <input type="hidden" name="id" value={court.id} />
                <input type="hidden" name="blockId" value={b.id} />
                <SubmitButton variant="outline" size="sm" data-confirm="Remover este bloqueio?" data-confirm-label="Remover">Remover</SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>

      {q.conflict && conflicts.length > 0 && (
        <div role="alert" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm">
          <p className="font-medium">Este bloqueio atinge {conflicts.length} reserva(s):</p>
          <ul className="my-2 list-disc pl-5">
            {conflicts.map((b) => (
              <li key={b.id}>{fmt(b.startAt)} a {fmt(b.endAt)} · {b.customer.name}</li>
            ))}
          </ul>
          {can("bookings.cancel") ? (
            <form action={createBlockAction} className="flex flex-col gap-2">
              <input type="hidden" name="id" value={court.id} />
              <input type="hidden" name="startAt" value={q.start} />
              <input type="hidden" name="endAt" value={q.end} />
              <input type="hidden" name="reason" value={q.reason} />
              <input type="hidden" name="note" value={q.note ?? ""} />
              <input type="hidden" name="cancelAffected" value="1" />
              <label className="flex flex-col gap-1">Motivo do cancelamento (registrado nas reservas)
                <input name="cancellationReason" required minLength={3} className={field} />
              </label>
              <SubmitButton className="self-start" data-confirm="Cancelar as reservas deste período e bloquear a quadra? Os clientes não são avisados automaticamente." data-confirm-label="Cancelar e bloquear">Cancelar as reservas e bloquear</SubmitButton>
            </form>
          ) : (
            <p>Peça a alguém com permissão para cancelar reservas.</p>
          )}
        </div>
      )}

      {can("blocks.manage") && (
        <form action={createBlockAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={court.id} />
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Início
            <input type="datetime-local" name="startAt" required defaultValue={q.start} className="!w-56" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Fim
            <input type="datetime-local" name="endAt" required defaultValue={q.end} className="!w-56" />
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Motivo
            <select name="reason" defaultValue={q.reason ?? "MAINTENANCE"} className={field}>
              {Object.entries(REASONS).map(([value, label]) => (<option key={value} value={value}>{label}</option>))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">Observação
            <input name="note" maxLength={300} defaultValue={q.note} className={field} />
          </label>
          <SubmitButton size="sm">Bloquear período</SubmitButton>
        </form>
      )}
      <p className="text-xs">Horários no fuso {tz}. {utcToLocalInput(new Date(), tz).replace("T", " ")} agora.</p>
    </section>
  );
}

export function DeleteSection({ court }: { court: Court }) {
  return (
    <section className="panel flex flex-col gap-2">
      <h2 className="">Excluir quadra</h2>
      <p className="text-sm">Só é possível sem reservas futuras. O histórico é mantido.</p>
      <form action={deleteCourtAction}>
        <input type="hidden" name="id" value={court.id} />
        <SubmitButton variant="outline" data-confirm="Excluir esta quadra? Ela deixa de aparecer, mas o histórico de reservas é mantido." data-confirm-label="Excluir quadra">Excluir quadra</SubmitButton>
      </form>
    </section>
  );
}
