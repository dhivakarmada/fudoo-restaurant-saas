"use client";
import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@repo/ui";
import { compressImage } from "@/lib/image";

/** Choose, preview, replace or remove an image. Validated and shrunk in the browser before it is sent. */
export function ImagePicker({ value, onChange, label, maxSide = 960, aspect = "aspect-[4/3]" }: { value: string; onChange: (url: string) => void; label: string; maxSide?: number; aspect?: string }) {
  const ref = useRef<HTMLInputElement>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const pick = async (f?: File) => { if (!f) return; setBusy(true); const r = await compressImage(f, maxSide); setBusy(false); if (r.url) { onChange(r.url); setErr(""); } else setErr(r.error ?? "Couldn’t use that image."); if (ref.current) ref.current.value = ""; };
  return (
    <div><p className="mb-1 text-[13px] font-medium">{label} <span className="font-normal text-muted">(optional)</span></p>
      <div className={`relative w-full max-w-sm overflow-hidden rounded-card border border-dashed border-line bg-surface-2 ${aspect}`}>
        {value ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={value} alt="" className="h-full w-full object-cover" /> : <button type="button" onClick={() => ref.current?.click()} className="flex h-full w-full flex-col items-center justify-center gap-1 text-ink-2 hover:text-ink"><ImagePlus size={24} aria-hidden /><span className="text-[13px] font-semibold">{busy ? "Processing…" : "Add a photo"}</span><span className="text-xs">PNG, JPEG or WebP</span></button>}
      </div>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label={label} onChange={(e) => void pick(e.target.files?.[0])} />
      {value && <div className="mt-2 flex gap-2"><Button onClick={() => ref.current?.click()}>Replace</Button><Button onClick={() => onChange("")}><Trash2 size={14} aria-hidden />Remove</Button></div>}
      {err && <p role="alert" className="mt-1 text-xs text-bad">{err}</p>}
    </div>
  );
}
