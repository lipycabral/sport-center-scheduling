"use client";

import { useEffect, useRef, useState } from "react";
import { recurrenceSummary } from "@/shared/utils/recurrence-labels";

type Frequency = "" | "WEEKLY" | "MONTHLY";

export function RecurrenceFields() {
  const root = useRef<HTMLFieldSetElement>(null);
  const [frequency, setFrequency] = useState<Frequency>("");
  const [repeats, setRepeats] = useState(4);
  const [when, setWhen] = useState({ date: "", time: "" });

  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form) return;
    const read = () => setWhen({ date: (form.elements.namedItem("date") as HTMLInputElement)?.value ?? "", time: (form.elements.namedItem("time") as HTMLInputElement)?.value ?? "" });
    read();
    const later = () => setTimeout(read, 0);
    form.addEventListener("input", later);
    return () => form.removeEventListener("input", later);
  }, []);

  return (
    <fieldset ref={root} className="flex flex-col gap-3 rounded-2xl border p-4">
      <legend className="px-1 text-sm font-bold">Recorrência</legend>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">Repetir
          <select name="recurrence" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
            <option value="">Não repete</option>
            <option value="WEEKLY">Semanal</option>
            <option value="MONTHLY">Mensal (mesma posição no mês)</option>
          </select>
        </label>
        {frequency && (
          <label className="flex flex-col gap-1 text-sm">Quantas vezes além da primeira
            <input name="repeats" type="number" min={1} max={52} required value={repeats} onChange={(e) => setRepeats(Math.min(52, Math.max(1, Number(e.target.value) || 1)))} className="!w-28" />
          </label>
        )}
      </div>
      {frequency && <p className="text-sm text-muted-foreground" aria-live="polite">{recurrenceSummary(frequency, repeats, when.date, when.time)}</p>}
    </fieldset>
  );
}
