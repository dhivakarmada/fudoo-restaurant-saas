"use client";
import { cn } from "@repo/ui";
import { useToast } from "@/lib/toast";

export function Toaster() {
  const items = useToast((s) => s.items);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[70] flex flex-col items-center gap-2 px-4">
      {items.map((t) => <div key={t.id} className={cn("rounded-field px-4 py-2.5 text-[13px] font-medium shadow-pop", t.tone === "bad" ? "bg-bad text-white" : "bg-ink text-bg")}>{t.msg}</div>)}
    </div>
  );
}
