"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

export function CourtSelect({ courts, courtId, date }: { courts: { id: string; name: string }[]; courtId: string; date: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <label className="flex flex-col gap-1 text-sm">Quadra
      <select value={courtId} disabled={pending} onChange={(e) => start(() => router.push(`/bookings/new?${new URLSearchParams({ courtId: e.target.value, date })}`))}>
        {courts.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
      </select>
    </label>
  );
}
