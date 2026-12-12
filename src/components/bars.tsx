export function Bars({ title, rows, unit = "" }: { title: string; rows: { label: string; value: number }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <section className="flex flex-col gap-2 rounded border p-3">
      <h2 className="text-sm font-medium">{title}</h2>
      {rows.length === 0 && <p className="text-xs">Sem dados no período.</p>}
      <ul className="flex flex-col gap-1">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[5rem_1fr_3.5rem] items-center gap-2 text-xs">
            <span className="truncate">{r.label}</span>
            <span className="h-3 rounded bg-gray-100" role="img" aria-label={`${r.label}: ${r.value}${unit}`}>
              <span className="block h-3 rounded bg-green-600" style={{ width: `${(r.value / max) * 100}%` }} />
            </span>
            <span className="text-right">{r.value}{unit}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
