import type { Court } from "@/generated/prisma/client";

const input = "rounded border px-3 py-2";

export function CourtFields({ court }: { court?: Court }) {
  const n = (v: number | null | undefined) => (v ?? "").toString();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">Nome
        <input name="name" required minLength={2} maxLength={80} defaultValue={court?.name} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Modalidade
        <input name="sportType" required defaultValue={court?.sportType} placeholder="futsal, beach tennis..." className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Preço por hora (R$)
        <input name="hourlyPrice" required inputMode="decimal" defaultValue={court?.hourlyPrice.toString()} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Capacidade (pessoas)
        <input name="capacity" type="number" min={1} defaultValue={n(court?.capacity)} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Status
        <select name="status" defaultValue={court?.status ?? "ACTIVE"} className={input}>
          <option value="ACTIVE">Ativa</option>
          <option value="INACTIVE">Inativa</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Duração padrão (min)
        <input name="defaultDurationMinutes" type="number" min={15} required defaultValue={court?.defaultDurationMinutes ?? 60} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Intervalo entre reservas (min)
        <input name="bufferMinutes" type="number" min={0} required defaultValue={court?.bufferMinutes ?? 0} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Duração mínima (min)
        <input name="minDurationMinutes" type="number" min={15} required defaultValue={court?.minDurationMinutes ?? 60} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Duração máxima (min)
        <input name="maxDurationMinutes" type="number" min={15} required defaultValue={court?.maxDurationMinutes ?? 120} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Antecedência mínima (min, vazio = padrão do estabelecimento)
        <input name="minAdvanceMinutes" type="number" min={0} defaultValue={n(court?.minAdvanceMinutes)} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Limite de dias futuros (vazio = padrão)
        <input name="maxAdvanceDays" type="number" min={0} defaultValue={n(court?.maxAdvanceDays)} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">Descrição
        <textarea name="description" maxLength={1000} rows={3} defaultValue={court?.description ?? ""} className={input} />
      </label>
    </div>
  );
}
