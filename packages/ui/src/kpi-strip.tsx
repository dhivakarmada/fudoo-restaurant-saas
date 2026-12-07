export interface KpiItem { label: string; value: string; note: React.ReactNode }
export function KpiStrip({ items }: { items: KpiItem[] }) {
  return (
    <section aria-label="Key figures" className="grid grid-cols-2 overflow-hidden rounded-card border border-line bg-surface sm:grid-cols-3 xl:grid-cols-5">
      {items.map((k) => (
        <div key={k.label} className="border-b border-r border-line p-5 [&:last-child]:border-r-0">
          <p className="text-[13px] font-medium text-ink-2">{k.label}</p>
          <p className="my-1 text-kpi font-semibold tabular-nums">{k.value}</p>
          <p className="text-xs text-ink-2">{k.note}</p>
        </div>
      ))}
    </section>
  );
}
