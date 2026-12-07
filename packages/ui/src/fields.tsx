import { useId, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Search } from "lucide-react";
import { cn } from "./cn";

const base = "w-full rounded-field border border-line bg-surface px-2.5 text-sm text-ink placeholder:text-muted aria-[invalid=true]:border-bad";
interface FieldProps { label: string; error?: string; hint?: string; optional?: boolean }
function Wrap({ label, error, hint, optional, id, children }: FieldProps & { id: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[13px] font-medium">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {children}
      {error ? <p id={id + "-e"} className="mt-1 text-xs text-bad">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-2">{hint}</p> : null}
    </div>
  );
}
export function TextField({ label, error, hint, optional, className, ...p }: FieldProps & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return <Wrap {...{ label, error, hint, optional, id }}><input id={id} aria-invalid={!!error} aria-describedby={error ? id + "-e" : undefined} {...p} className={cn(base, "h-9", className)} /></Wrap>;
}
export function SelectField({ label, error, hint, optional, options, className, ...p }: FieldProps & SelectHTMLAttributes<HTMLSelectElement> & { options: (string | { value: string; label: string })[] }) {
  const id = useId();
  return (
    <Wrap {...{ label, error, hint, optional, id }}>
      <select id={id} aria-invalid={!!error} {...p} className={cn(base, "h-9", className)}>
        {options.map((o) => typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Wrap>
  );
}
export function TextAreaField({ label, error, hint, optional, className, ...p }: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return <Wrap {...{ label, error, hint, optional, id }}><textarea id={id} rows={3} aria-invalid={!!error} {...p} className={cn(base, "py-2", className)} /></Wrap>;
}
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} title={label} onClick={(e) => { e.stopPropagation(); onChange(!checked); }}
      className={cn("relative h-5 w-9 flex-none rounded-full transition-colors duration-150", checked ? "bg-accent" : "bg-line")}>
      <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-surface shadow transition-all duration-150", checked ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}
export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-64">
      <Search size={16} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className={cn(base, "h-9 pl-8")} />
    </div>
  );
}
export function CheckField({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />{label}</label>;
}
