"use client";
import { useRef } from "react";
import { cn } from "./cn";

/** 16 single-character boxes in four groups of four: [][][][] [][][][] [][][][] [][][][]. Paste a whole key into any box. Case-sensitive. */
export function KeyBoxes({ value, onChange, readOnly, label = "Recovery key" }: { value: string; onChange?: (v: string) => void; readOnly?: boolean; label?: string }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]), chars = Array.from({ length: 16 }, (_, i) => (value[i] && value[i] !== " " ? value[i]! : ""));
  const commit = (arr: string[]) => onChange?.(arr.map((c) => c || " ").join("").replace(/\s+$/, ""));
  const type = (i: number, raw: string) => {
    const clean = raw.replace(/[^A-Za-z0-9]/g, ""); if (!clean) { const a = [...chars]; a[i] = ""; commit(a); return; }
    const a = [...chars]; let k = i; for (const c of clean) { if (k > 15) break; a[k++] = c; } commit(a); refs.current[Math.min(k, 15)]?.focus();
  };
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {[0, 1, 2, 3].map((g) => (
        <div key={g} className="flex items-center gap-1">
          {[0, 1, 2, 3].map((j) => { const i = g * 4 + j; return (
            <input key={i} ref={(el) => { refs.current[i] = el; }} value={chars[i]} readOnly={readOnly} maxLength={16} inputMode="text" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false}
              aria-label={`${label}, character ${i + 1} of 16`} onChange={(e) => type(i, e.target.value)} onFocus={(e) => e.target.select()}
              onKeyDown={(e) => { if (e.key === "Backspace" && !chars[i] && i > 0) refs.current[i - 1]?.focus(); if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus(); if (e.key === "ArrowRight" && i < 15) refs.current[i + 1]?.focus(); }}
              className={cn("h-11 w-8 rounded-field border border-line bg-surface text-center font-mono text-lg font-semibold sm:w-9", readOnly && "bg-surface-2")} />); })}
          {g < 3 && <span aria-hidden className="ml-1 text-muted">–</span>}
        </div>))}
    </div>
  );
}
