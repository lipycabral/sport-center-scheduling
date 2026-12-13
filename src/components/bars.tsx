export function Bars({ title, rows, unit = "" }: { title: string; rows: { label: string; value: number }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="flex flex-col gap-2 card p-5">
      <h2 className="text-base font-bold">{title}</h2>
      {rows.length === 0 && <p className="text-xs">Sem dados no período.</p>}
      <ul className="flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[5rem_1fr_3.5rem] items-center gap-2 text-xs">
            <span className="truncate">{r.label}</span>
            <span className="h-3 overflow-hidden rounded-full bg-secondary" role="img" aria-label={`${r.label}: ${r.value}${unit}`}>
              <span className="block h-3 rounded-full bg-primary" style={{ width: `${(r.value / max) * 100}%` }} />
            </span>
            <span className="text-right">{r.value}{unit}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
