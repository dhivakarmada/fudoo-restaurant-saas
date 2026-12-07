import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost";
const styles: Record<Variant, string> = {
  primary: "bg-accent text-accent-ink border-accent hover:brightness-110",
  secondary: "bg-surface text-ink border-line hover:bg-surface-2",
  ghost: "bg-transparent text-accent border-transparent hover:underline",
};
export function Button({ variant = "secondary", className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...p}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-field border px-3.5 text-[13px] font-semibold transition-colors duration-150",
        "disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
        styles[variant], className,
      )}
    />
  );
}
export function IconButton({ label, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...p} aria-label={label} title={label}
      className={cn("relative grid h-9 w-9 place-items-center rounded-field border border-line bg-surface hover:bg-surface-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent", className)}
    />
  );
}
