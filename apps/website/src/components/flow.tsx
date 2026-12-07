"use client";
import { useEffect, useState } from "react";
import { ChefHat, QrCode, Receipt, Send, Truck } from "lucide-react";
import { cn } from "@repo/ui";

const STEPS = [
  { icon: QrCode, title: "Guest scans", line: "Table 08 · 2 × Chicken Dum Biryani, 2 × Mango Lassi", sub: "Order placed in 12 seconds. Prices checked by the server." },
  { icon: ChefHat, title: "Kitchen cooks", line: "Biryani station · accepted · 25 min target", sub: "A chime sounds. Each station sees only its own items." },
  { icon: Send, title: "Counter alerted", line: "Ready · auto-assigned to Kiran", sub: "The best on-duty waiter for that table is picked instantly." },
  { icon: Truck, title: "Waiter delivers", line: "Kiran collected #1042 · on the way to Table 08", sub: "Alerts repeat until acknowledged, so nothing is missed." },
  { icon: Receipt, title: "One bill", line: "Table 08 · ₹1,180 · split UPI + cash · paid", sub: "Every order from the table, billed once, to the rupee." },
];
/** Auto-playing walkthrough of one order, from QR scan to paid bill. */
export function Flow() {
  const [i, setI] = useState(0), [paused, setPaused] = useState(false);
  useEffect(() => { if (paused) return; const t = setInterval(() => setI((x) => (x + 1) % STEPS.length), 2600); return () => clearInterval(t); }, [paused]);
  const s = STEPS[i]!;
  return (
    <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} className="rounded-[28px] border border-line bg-surface p-6 shadow-[0_30px_80px_-40px_rgba(32,34,31,.35)] sm:p-8">
      <div className="relative mb-8 flex items-center justify-between">
        <div className="absolute inset-x-5 top-1/2 h-px -translate-y-1/2 bg-line" aria-hidden /><div className="absolute left-5 top-1/2 h-px origin-left -translate-y-1/2 bg-accent transition-all duration-700" style={{ width: `calc((100% - 2.5rem) * ${i / (STEPS.length - 1)})` }} aria-hidden />
        {STEPS.map((st, k) => <button key={st.title} onClick={() => setI(k)} aria-label={st.title} aria-current={k === i} className={cn("relative z-10 grid h-11 w-11 place-items-center rounded-full border-2 transition-colors duration-500", k < i ? "border-accent bg-accent text-accent-ink" : k === i ? "anim-ring border-accent bg-surface text-accent" : "border-line bg-surface text-muted")}><st.icon size={18} aria-hidden /></button>)}
      </div>
      <div key={i} className="anim-swap"><p className="text-xs font-bold uppercase tracking-widest text-accent">Step {i + 1} of {STEPS.length}</p><h3 className="mt-1 font-display text-3xl font-semibold">{s.title}</h3>
        <p className="mt-3 rounded-2xl bg-bg px-4 py-3 font-semibold">{s.line}</p><p className="mt-3 text-ink-2">{s.sub}</p></div>
    </div>
  );
}
