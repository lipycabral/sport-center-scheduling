"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type Props = { courtId: string; date: string; today: string; prev: string | null; next: string; children: ReactNode };

export function DayPicker({ courtId, date, today, prev, next, children }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const [value, setValue] = useState(date);
  const go = (to: string) => {
    if (!to) return;
    setTarget(to);
    start(() => router.push(`/book?${new URLSearchParams({ courtId, date: to })}`));
  };
  const busy = (to: string | null) => pending && target === to;
  const spin = <Loader2 className="size-4 animate-spin" aria-hidden />;

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); go(value); }} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">Dia
          <input type="date" name="date" min={today} value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <Button type="submit" variant="outline" className="h-11" disabled={pending} aria-busy={busy(value)}>
          {busy(value) && spin}
          {busy(value) ? "Buscando..." : "Ver horários"}
        </Button>
      </form>
      <nav className="flex flex-wrap gap-2">
        {prev && (
          <button type="button" className="tab" disabled={pending} onClick={() => { setValue(prev); go(prev); }}>
            {busy(prev) ? spin : "‹"} Dia anterior
          </button>
        )}
        <button type="button" className="tab" disabled={pending} onClick={() => { setValue(next); go(next); }}>
          Próximo dia {busy(next) ? spin : "›"}
        </button>
      </nav>
      <div className={pending ? "pointer-events-none flex flex-col gap-3 opacity-50 transition-opacity" : "flex flex-col gap-3 transition-opacity"} aria-busy={pending}>
        {children}
      </div>
    </>
  );
}
