"use client";

import { Loader2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { recurrenceSummary, type Recurrence } from "@/shared/utils/recurrence-labels";

export function RecurrencePicker({ date, value, max }: { date: string; value: Recurrence | null; max: number }) {
  const router = useRouter();
  const path = usePathname();
  const current = useSearchParams();
  const [pending, start] = useTransition();

  const change = (frequency: string, repeats: number) => {
    const next = new URLSearchParams(current);
    next.delete("startAt");
    next.set("date", date);
    if (frequency) {
      next.set("recurrence", frequency);
      next.set("repeats", String(repeats));
    } else {
      next.delete("recurrence");
      next.delete("repeats");
    }
    start(() => router.replace(`${path}?${next}`, { scroll: false }));
  };

  return (
    <fieldset className="flex flex-col gap-3 rounded-2xl border p-4" aria-busy={pending}>
      <legend className="px-1 text-sm font-bold">Recorrência</legend>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-medium">Repetir
          <select value={value?.frequency ?? ""} disabled={pending} onChange={(e) => change(e.target.value, value?.repeats ?? 4)}>
            <option value="">Não repete</option>
            <option value="WEEKLY">Semanal</option>
            <option value="MONTHLY">Mensal (mesma posição no mês)</option>
          </select>
        </label>
        {value && (
          <label className="flex flex-col gap-1 text-sm font-medium">Quantas vezes além da primeira
            <select value={value.repeats} disabled={pending} onChange={(e) => change(value.frequency, Number(e.target.value))} className="!w-28">
              {Array.from({ length: max }, (_, i) => i + 1).map((n) => (<option key={n} value={n}>{n}</option>))}
            </select>
          </label>
        )}
        {pending && <Loader2 className="mb-3 size-4 animate-spin" aria-hidden />}
      </div>
      {value && <p className="text-sm text-muted-foreground" aria-live="polite">{recurrenceSummary(value.frequency, value.repeats, date, "")}</p>}
    </fieldset>
  );
}
