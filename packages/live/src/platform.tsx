"use client";
import { useEffect, useState } from "react";
import { Wrench } from "lucide-react";
import { API } from "./index";

export interface PlatformInfo { name: string; maintenance: boolean; maintenanceMessage: string; supportEmail: string }
/* One shared poller per page (not one per component): platform name and maintenance flag, refreshed every 8 seconds. */
let current: PlatformInfo = { name: "fudoo", maintenance: false, maintenanceMessage: "", supportEmail: "" };
const subs = new Set<(p: PlatformInfo) => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
async function poll() {
  try { const j = await (await fetch(`${API}/api/platform`, { cache: "no-store" })).json(); if (j.success) { current = j.data as PlatformInfo; subs.forEach((f) => f(current)); } } catch { /* keep last value */ }
  if (subs.size) timer = setTimeout(() => void poll(), 8000);
}
export function usePlatform(): PlatformInfo {
  const [p, setP] = useState<PlatformInfo>(current);
  useEffect(() => { subs.add(setP); setP(current); if (subs.size === 1) void poll(); return () => { subs.delete(setP); if (!subs.size && timer) clearTimeout(timer); }; }, []);
  return p;
}
export function PlatformBanner() {
  const p = usePlatform();
  if (!p.maintenance) return null;
  return <p role="status" className="flex items-center justify-center gap-2 bg-warn-bg px-4 py-2 text-center text-[13px] font-semibold text-warn"><Wrench size={14} aria-hidden />{p.maintenanceMessage}</p>;
}
export function PlatformMark({ className = "" }: { className?: string }) {
  const p = usePlatform();
  return <span className={`inline-flex items-center gap-2.5 font-bold ${className}`}><span className="grid h-8 w-8 flex-none place-items-center rounded-field bg-accent text-base text-accent-ink">{p.name[0]?.toLowerCase()}</span><span>{p.name}</span></span>;
}
