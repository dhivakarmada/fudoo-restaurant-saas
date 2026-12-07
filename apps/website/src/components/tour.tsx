"use client";
import { useState } from "react";
import { cn } from "@repo/ui";

const Dot = ({ c }: { c: string }) => <span className={cn("inline-block h-2 w-2 rounded-full", c)} />;
const Bar = ({ w, c = "bg-line" }: { w: string; c?: string }) => <div className={cn("h-2 rounded-full", c)} style={{ width: w }} />;
const Frame = ({ children, dark, phone }: { children: React.ReactNode; dark?: boolean; phone?: boolean }) => <div className={cn("mx-auto overflow-hidden rounded-[28px] border-[6px] shadow-[0_30px_60px_-30px_rgba(0,0,0,.4)]", dark ? "border-[#2B2F29] bg-[#171917] text-[#F5F5EF]" : "border-[#E8E9E3] bg-white", phone ? "w-[260px]" : "w-full max-w-xl")}>{children}</div>;
const SCREENS: Record<string, React.ReactNode> = {
  Guest: <Frame phone><div className="h-28 bg-gradient-to-br from-accent to-[#2d3a28] p-4 text-white"><p className="font-display text-2xl font-semibold">Spice Route</p><p className="text-[11px] opacity-80">Table 08 · Open now</p></div>
    <div className="flex gap-1.5 overflow-hidden px-3 py-2">{["Starters", "Mains", "Drinks"].map((c, i) => <span key={c} className={cn("rounded-full border px-2.5 py-0.5 text-[10px] font-semibold", i === 1 ? "border-accent bg-accent text-white" : "border-line")}>{c}</span>)}</div>
    {["Chicken Dum Biryani", "Paneer Butter Masala"].map((d, i) => <div key={d} className="mx-3 mb-2 flex items-center gap-2 rounded-2xl border border-line p-2"><div className="h-12 w-12 rounded-xl bg-accent-soft" /><div className="flex-1"><p className="text-[11px] font-bold">{d}</p><Bar w="70%" /><p className="mt-1 text-[11px] font-bold">₹{340 - i * 40}</p></div><span className="rounded-full border border-accent px-2 py-0.5 text-[10px] font-bold text-accent">ADD</span></div>)}
    <div className="m-3 rounded-full bg-accent px-4 py-2.5 text-center text-[11px] font-bold text-white">2 items · View cart · ₹680</div></Frame>,
  Kitchen: <Frame dark><div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-[11px]"><b>Spice Route · Kitchen</b><span className="text-[#5DB98A]">● Live</span></div>
    <div className="grid grid-cols-3 gap-2 p-3">{[["New", "#1044", "Table 02", "border-[#E2AE58]"], ["Preparing", "#1042", "Table 08", "border-white/15"], ["Ready", "#1039", "Table 11", "border-[#5DB98A]"]].map(([h, n, t, b]) => <div key={h}><p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-white/50">{h}</p><div className={cn("rounded-xl border-2 bg-[#222521] p-2", b)}><p className="text-lg font-bold leading-none">{n}</p><p className="text-[10px] text-white/60">{t}</p><div className="mt-2 space-y-1"><Bar w="90%" c="bg-white/20" /><Bar w="60%" c="bg-white/20" /></div><div className={cn("mt-2 rounded-lg py-1 text-center text-[10px] font-bold", h === "New" ? "bg-[#8FA884] text-[#151714]" : h === "Preparing" ? "bg-[#5DB98A] text-[#151714]" : "bg-white/10")}>{h === "New" ? "Accept" : h === "Preparing" ? "Mark ready" : "Dispatch"}</div></div></div>)}</div></Frame>,
  Counter: <Frame><div className="flex items-center justify-between border-b border-line px-4 py-2 text-[11px]"><b>Counter</b><span className="rounded-full bg-accent-soft px-2 py-0.5 font-bold text-accent">⚡ Auto-assign ON</span></div>
    <div className="space-y-2 p-3">{[["#1042", "Table 08", "Kiran"], ["#1043", "Table 05", "Mohan"]].map(([n, t, w]) => <div key={n} className="rounded-2xl border-2 border-[#27845C] p-3"><div className="flex items-end justify-between"><p className="text-3xl font-bold leading-none">{n}</p><span className="rounded-full bg-[#E4F2EB] px-2 py-0.5 text-[10px] font-bold text-[#27845C]">Ready</span></div><p className="text-[11px] text-ink-2">{t}</p><p className="mt-2 text-[11px] font-bold text-accent">⚡ Assigned to {w}</p></div>)}
      <div className="flex gap-1.5">{["Kiran · 1 active", "Mohan · 1 active"].map((w) => <span key={w} className="rounded-full border border-[#27845C] bg-[#E4F2EB] px-2 py-1 text-[10px] font-bold text-[#27845C]">● {w}</span>)}</div></div></Frame>,
  Waiter: <Frame phone><div className="flex items-center justify-between px-3 py-2 text-[11px]"><b>Kiran</b><span className="rounded-full bg-[#E4F2EB] px-2 py-0.5 font-bold text-[#27845C]">On duty · 3h 25m</span></div>
    <div className="mx-3 animate-pulse rounded-2xl border-2 border-accent bg-accent-soft p-3"><p className="text-[13px] font-bold text-accent">Pick up #1042</p><p className="text-[11px] text-ink-2">Table 08 is ready at the counter</p><div className="mt-2 rounded-lg border border-accent py-1 text-center text-[11px] font-bold text-accent">Got it</div></div>
    <div className="m-3 rounded-2xl border border-line p-3"><p className="text-2xl font-bold leading-none">#1042</p><p className="text-[11px] text-ink-2">2 × Biryani, 2 × Lassi</p><div className="mt-3 rounded-xl bg-accent py-3 text-center text-[11px] font-bold text-white">I’ve collected it</div></div></Frame>,
  Manager: <Frame><div className="border-b border-line px-4 py-2 text-[11px]"><b>Jubilee Hills</b> · Branch manager</div><div className="grid grid-cols-4 gap-2 p-3">{[["₹54.8k", "Revenue"], ["86", "Orders"], ["₹637", "Avg"], ["11/18", "Tables"]].map(([v, k]) => <div key={k} className="rounded-xl bg-bg p-2 text-center"><p className="text-sm font-bold">{v}</p><p className="text-[9px] text-ink-2">{k}</p></div>)}</div>
    <div className="grid grid-cols-2 gap-2 px-3 pb-3"><div className="rounded-xl border border-line p-2"><p className="mb-1 text-[10px] font-bold">Team on duty</p>{["Kiran", "Mohan", "Ravi (chef)"].map((n, i) => <p key={n} className="flex items-center gap-1.5 text-[10px]"><Dot c={i < 2 ? "bg-[#27845C]" : "bg-line"} />{n}</p>)}</div><div className="rounded-xl border border-line p-2"><p className="mb-1 text-[10px] font-bold">Requests</p><p className="text-[10px]">Table 02 · Bill</p><p className="text-[10px] text-ink-2">→ Kiran on the way</p></div></div></Frame>,
  Owner: <Frame><div className="border-b border-line px-4 py-2 text-[11px]"><b>All branches</b> · Owner</div><div className="space-y-3 p-4">{[["Jubilee Hills", "88%", "₹54.8k"], ["Madhapur", "72%", "₹44.9k"], ["Kondapur", "41%", "₹25.1k"]].map(([n, w, v]) => <div key={n}><div className="flex justify-between text-[11px]"><b>{n}</b><span>{v}</span></div><div className="mt-1 h-2 rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{ width: w }} /></div></div>)}<p className="text-[10px] text-ink-2">Each branch has its own menu, team, tables and dashboard.</p></div></Frame>,
};
const TABS: Record<string, string[]> = {
  Guest: ["Scan the table QR, no app to install", "Photos, options, notes and a clear bill", "Live tracking; order again and call the waiter"],
  Kitchen: ["New orders with a loud, pleasant chime", "By status, by station or compact grid", "Timers and delayed-order warnings"],
  Counter: ["Waiters assigned automatically, fairly", "Who’s on duty and how busy, at a glance", "Generate bills and take split payments"],
  Waiter: ["Start your shift, get only your alerts", "Alerts repeat until you tap “Got it”", "Pick up, deliver, bill the table"],
  Manager: ["Own dashboard for the branch", "Menu, prices, photos, tables and staff", "Requests, shifts and escalations"],
  Owner: ["Combined and per-branch numbers", "Independent menus for every branch", "Plans, limits and branding in one place"],
};
/** Interactive tour: pick a role and see the screen they use all day. */
export function Tour() {
  const [tab, setTab] = useState("Guest");
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <div role="tablist" aria-label="Roles" className="mb-6 flex flex-wrap gap-2">{Object.keys(TABS).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn("rounded-full border px-4 py-2 text-[13px] font-semibold transition-colors", tab === t ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface hover:bg-surface-2")}>{t}</button>)}</div>
        <div key={tab} className="anim-swap"><h3 className="font-display text-3xl font-semibold">{tab === "Guest" ? "For your guests" : tab === "Kitchen" ? "For your chefs" : tab === "Counter" ? "For the counter" : tab === "Waiter" ? "For your waiters" : tab === "Manager" ? "For branch managers" : "For owners"}</h3>
          <ul className="mt-4 space-y-3">{TABS[tab]!.map((b) => <li key={b} className="flex gap-3 text-ink-2"><span className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-accent" />{b}</li>)}</ul></div>
      </div>
      <div key={tab + "s"} className="anim-swap">{SCREENS[tab]}<p className="mt-3 text-center text-xs text-ink-2">Illustrative screens. Names and numbers are examples.</p></div>
    </div>
  );
}
