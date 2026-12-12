import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { pageAuth } from "@/modules/auth/server";
import { requirePermission } from "@/modules/auth/session";
import { findBlockConflicts, getCourt, listBlocks } from "@/modules/courts/service";
import { AppError } from "@/shared/errors/app-error";
import { parseId } from "@/shared/utils/ids";
import { localToUtc, minutesToTime, utcToLocalInput } from "@/shared/utils/time";
import {
  createBlockAction,
  deleteCourtAction,
  removeBlockAction,
  saveScheduleAction,
  updateCourtAction,
  uploadCourtImageAction,
} from "../actions";
import { CourtFields } from "../court-form";
import { COURT_ERRORS } from "../error-messages";

const DAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const REASONS: Record<string, string> = {
  MAINTENANCE: "Manutenção",
  PRIVATE_EVENT: "Evento particular",
  UNAVAILABLE: "Indisponibilidade",
  INTERNAL_USE: "Uso interno",
};
const MESSAGES: Record<string, string> = {
  created: "Quadra criada.",
  updated: "Dados salvos.",
  image: "Imagem atualizada.",
  schedule: "Horários salvos.",
  block: "Bloqueio criado.",
  unblock: "Bloqueio removido.",
};
const field = "rounded border px-2 py-1 text-sm";

export default async function CourtPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string>>;
}) {
  const auth = await pageAuth();
  if (!auth.permissions.has("courts.view")) redirect("/");
  const ctx = requirePermission(auth, "courts.view");
  const id = parseId((await params).id);
  const court = await getCourt(ctx, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const q = await searchParams;
  const tz = auth.timezone ?? "America/Sao_Paulo";
  const can = (c: Parameters<typeof auth.permissions.has>[0]) => auth.permissions.has(c);
  const blocks = await listBlocks(ctx, id);

  const conflictStart = q.conflict && q.start ? localToUtc(q.start, tz) : null;
  const conflictEnd = q.conflict && q.end ? localToUtc(q.end, tz) : null;
  const conflicts = conflictStart && conflictEnd ? await findBlockConflicts(ctx, id, conflictStart, conflictEnd) : [];
  const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: tz, dateStyle: "short", timeStyle: "short" });

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">{court.name}</h1>
        {q.ok && <p className="text-sm text-green-700">{MESSAGES[q.ok] ?? "Feito."}</p>}
        {q.error && <p role="alert" className="text-sm text-red-700">{COURT_ERRORS[q.error] ?? "Não foi possível concluir."}</p>}
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Dados da quadra</h2>
        {can("courts.update") ? (
          <form action={updateCourtAction} className="flex flex-col gap-4">
            <input type="hidden" name="id" value={court.id} />
            <CourtFields court={court} />
            <Button type="submit" className="self-start">Salvar</Button>
          </form>
        ) : (
          <p className="text-sm">{court.sportType} · R$ {court.hourlyPrice.toString()}/h · duração padrão {court.defaultDurationMinutes} min</p>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Imagem</h2>
        {court.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={court.imageUrl} alt={court.name} className="h-40 w-64 rounded object-cover" />
        )}
        {can("courts.update") && (
          <form action={uploadCourtImageAction} className="flex items-center gap-2">
            <input type="hidden" name="id" value={court.id} />
            <input type="file" name="file" accept="image/png,image/jpeg,image/webp" required className="text-sm" />
            <Button type="submit" variant="outline">Enviar</Button>
          </form>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Horários de funcionamento</h2>
        <form action={saveScheduleAction} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={court.id} />
          {court.schedules.map((s) => (
            <div key={s.dayOfWeek} className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex w-28 items-center gap-2">
                <input type="checkbox" name={`available_${s.dayOfWeek}`} defaultChecked={s.isAvailable} disabled={!can("courts.update")} />
                {DAYS[s.dayOfWeek]}
              </label>
              <input type="time" name={`open_${s.dayOfWeek}`} defaultValue={minutesToTime(s.openingMinute)} disabled={!can("courts.update")} className={field} />
              <span>às</span>
              <input type="time" name={`close_${s.dayOfWeek}`} defaultValue={minutesToTime(s.closingMinute === 1440 ? 1439 : s.closingMinute)} disabled={!can("courts.update")} className={field} />
            </div>
          ))}
          {can("courts.update") && <Button type="submit" className="self-start">Salvar horários</Button>}
        </form>
      </section>

      <section id="blocks" className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Bloqueios</h2>
        {blocks.length === 0 && <p className="text-sm">Nenhum bloqueio futuro.</p>}
        <ul className="flex flex-col gap-2">
          {blocks.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 rounded border p-2 text-sm">
              <span>{fmt(b.startAt)} até {fmt(b.endAt)} · {REASONS[b.reason]}{b.note ? ` · ${b.note}` : ""}</span>
              {can("blocks.manage") && (
                <form action={removeBlockAction}>
                  <input type="hidden" name="id" value={court.id} />
                  <input type="hidden" name="blockId" value={b.id} />
                  <Button type="submit" variant="outline" size="sm">Remover</Button>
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
                <Button type="submit" className="self-start">Cancelar as reservas e bloquear</Button>
              </form>
            ) : (
              <p>Peça a alguém com permissão para cancelar reservas.</p>
            )}
          </div>
        )}

        {can("blocks.manage") && (
          <form action={createBlockAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={court.id} />
            <label className="flex flex-col text-xs">Início
              <input type="datetime-local" name="startAt" required defaultValue={q.start} className={field} />
            </label>
            <label className="flex flex-col text-xs">Fim
              <input type="datetime-local" name="endAt" required defaultValue={q.end} className={field} />
            </label>
            <label className="flex flex-col text-xs">Motivo
              <select name="reason" defaultValue={q.reason ?? "MAINTENANCE"} className={field}>
                {Object.entries(REASONS).map(([value, label]) => (<option key={value} value={value}>{label}</option>))}
              </select>
            </label>
            <label className="flex flex-col text-xs">Observação
              <input name="note" maxLength={300} defaultValue={q.note} className={field} />
            </label>
            <Button type="submit" size="sm">Bloquear período</Button>
          </form>
        )}
        <p className="text-xs">Horários no fuso {tz}. {utcToLocalInput(new Date(), tz).replace("T", " ")} agora.</p>
      </section>

      {can("courts.delete") && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-medium">Excluir quadra</h2>
          <p className="text-sm">Só é possível sem reservas futuras. O histórico é mantido.</p>
          <form action={deleteCourtAction}>
            <input type="hidden" name="id" value={court.id} />
            <Button type="submit" variant="outline">Excluir quadra</Button>
          </form>
        </section>
      )}
    </div>
  );
}
