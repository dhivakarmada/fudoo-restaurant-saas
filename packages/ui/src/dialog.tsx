"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "./cn";

/** Native <dialog>: focus trap, Escape to close and inert background come from the browser. */
export function Dialog({ open, onClose, title, children, footer, side, bottom }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; side?: boolean; bottom?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onMouseDown={(e) => { if (e.target === ref.current) onClose(); }} aria-label={title}
      className={cn("bg-surface p-0 text-ink shadow-pop backdrop:bg-black/35",
        side ? "m-0 ml-auto h-screen max-h-none w-full max-w-md rounded-none border-l border-line" : bottom ? "m-0 mt-auto w-full max-w-none rounded-t-panel border border-line sm:m-auto sm:max-w-lg sm:rounded-modal" : "m-auto w-[calc(100%-32px)] max-w-lg rounded-modal border border-line")}>
      {open && (
        <div className={cn("flex flex-col", side ? "h-screen" : "max-h-[88vh]")}>
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="text-[17px] font-semibold">{title}</h2>
            <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-field hover:bg-surface-2"><X size={18} /></button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}
