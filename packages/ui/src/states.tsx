import { Inbox, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "./cn";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-field bg-surface-2", className)} />;
}
function State({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-2 rounded-card border border-line bg-surface px-4 py-16 text-center">
      <Icon size={32} className="text-muted" aria-hidden />
      <h3 className="text-[17px] font-semibold">{title}</h3>
      <p className="max-w-sm text-ink-2">{text}</p>
      {children && <div className="mt-2 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}
export const EmptyState = (p: { title: string; text: string; children?: React.ReactNode }) => <State icon={Inbox} {...p} />;
export const ErrorState = (p: { title: string; text: string; children?: React.ReactNode }) => <State icon={TriangleAlert} {...p} />;
