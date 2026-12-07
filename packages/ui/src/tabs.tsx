import { cn } from "./cn";
export function StatusTabs({ tabs, value, onChange }: { tabs: { id: string; label: string; count?: number }[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cn("-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-[13px] font-semibold transition-colors",
            value === t.id ? "border-accent text-accent" : "border-transparent text-ink-2 hover:text-ink")}>
          {t.label}{t.count !== undefined && <span className="rounded-full bg-surface-2 px-1.5 text-xs font-medium text-ink-2">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
