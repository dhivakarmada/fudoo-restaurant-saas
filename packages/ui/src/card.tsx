import { cn } from "./cn";
export function Card({ title, aside, children, className }: { title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("min-w-0 rounded-card border border-line bg-surface p-5", className)}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h3 className="text-card font-semibold">{title}</h3>{aside}
      </div>
      {children}
    </section>
  );
}
