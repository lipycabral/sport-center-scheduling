"use client";

import { useEffect, useRef, useState } from "react";
import { weekdayOf } from "@/shared/utils/time";
import { WEEKDAYS } from "@/shared/utils/recurrence-labels";

type Frequency = "" | "WEEKLY" | "MONTHLY";
const ORDINAL = ["", "1ª", "2ª", "3ª", "4ª", "5ª"];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function summary(frequency: Frequency, repeats: number, date: string, time: string) {
  if (!frequency) return "";
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const weekday = valid ? WEEKDAYS[weekdayOf(date)] : null;
  const nth = valid ? Math.ceil(Number(date.slice(8)) / 7) : 0;
  const at = time ? ` às ${time}` : "";
  const total = `${repeats + 1} reservas no total`;
  if (frequency === "WEEKLY") return `Toda ${weekday ?? "semana"}${at}, por mais ${plural(repeats, "semana", "semanas")} (${total}).`;
  const when = weekday ? `${ORDINAL[nth]} ${weekday} do mês` : "mesma posição no mês";
  const extra = nth === 5 ? " Meses sem a 5ª ocorrência serão avisados e pulados." : "";
  return `Todo mês na ${when}${at}, por mais ${plural(repeats, "mês", "meses")} (${total}).${extra}`;
}

export function RecurrenceFields({ fixed, max = 52 }: { fixed?: { date: string; time: string }; max?: number }) {
  const root = useRef<HTMLFieldSetElement>(null);
  const [frequency, setFrequency] = useState<Frequency>("");
  const [repeats, setRepeats] = useState(4);
  const [when, setWhen] = useState(fixed ?? { date: "", time: "" });

  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form || fixed) return;
    const read = () => setWhen({ date: (form.elements.namedItem("date") as HTMLInputElement)?.value ?? "", time: (form.elements.namedItem("time") as HTMLInputElement)?.value ?? "" });
    read();
    const later = () => setTimeout(read, 0);
    form.addEventListener("input", later);
    return () => form.removeEventListener("input", later);
  }, [fixed]);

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
            <input name="repeats" type="number" min={1} max={max} required value={repeats} onChange={(e) => setRepeats(Math.min(max, Math.max(1, Number(e.target.value) || 1)))} className="!w-28" />
          </label>
        )}
      </div>
      {frequency && <p className="text-sm text-muted-foreground" aria-live="polite">{summary(frequency, repeats, when.date, when.time)}</p>}
    </fieldset>
  );
}
