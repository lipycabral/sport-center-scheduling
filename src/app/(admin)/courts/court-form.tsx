import type { Court } from "@/generated/prisma/client";

const input = "";

const blank = { name: "", sportType: "", hourlyPrice: "", capacity: "", status: "ACTIVE", defaultDurationMinutes: 60, bufferMinutes: 0, minDurationMinutes: 60, maxDurationMinutes: 120, minAdvanceMinutes: "", maxAdvanceDays: "", description: "" };

function valuesOf(court?: Court) {
  if (!court) return blank;
  const n = (v: number | null) => (v ?? "").toString();
  return {
    name: court.name,
    sportType: court.sportType,
    hourlyPrice: court.hourlyPrice.toFixed(2).replace(".", ","),
    capacity: n(court.capacity),
    status: court.status,
    defaultDurationMinutes: court.defaultDurationMinutes,
    bufferMinutes: court.bufferMinutes,
    minDurationMinutes: court.minDurationMinutes,
    maxDurationMinutes: court.maxDurationMinutes,
    minAdvanceMinutes: n(court.minAdvanceMinutes),
    maxAdvanceDays: n(court.maxAdvanceDays),
    description: court.description ?? "",
  };
}

export function CourtFields({ court }: { court?: Court }) {
  const v = valuesOf(court);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">Nome
        <input name="name" required minLength={2} maxLength={80} defaultValue={v.name} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Modalidade
        <input name="sportType" required defaultValue={v.sportType} placeholder="futsal, beach tennis..." className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Preço por hora (R$)
        <input name="hourlyPrice" data-mask="money" placeholder="0,00" required inputMode="decimal" defaultValue={v.hourlyPrice} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Capacidade (pessoas)
        <input name="capacity" type="number" min={1} defaultValue={v.capacity} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Status
        <select name="status" defaultValue={v.status} className={input}>
          <option value="ACTIVE">Ativa</option>
          <option value="INACTIVE">Inativa</option>
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">Duração padrão (min)
        <input name="defaultDurationMinutes" type="number" min={15} required defaultValue={v.defaultDurationMinutes} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Intervalo entre reservas (min)
        <input name="bufferMinutes" type="number" min={0} required defaultValue={v.bufferMinutes} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Duração mínima (min)
        <input name="minDurationMinutes" type="number" min={15} required defaultValue={v.minDurationMinutes} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Duração máxima (min)
        <input name="maxDurationMinutes" type="number" min={15} required defaultValue={v.maxDurationMinutes} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Antecedência mínima (min, vazio = padrão do estabelecimento)
        <input name="minAdvanceMinutes" type="number" min={0} defaultValue={v.minAdvanceMinutes} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm">Limite de dias futuros (vazio = padrão)
        <input name="maxAdvanceDays" type="number" min={0} defaultValue={v.maxAdvanceDays} className={input} />
      </label>
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">Descrição
        <textarea name="description" maxLength={1000} rows={3} defaultValue={v.description} className={input} />
      </label>
    </div>
  );
}
