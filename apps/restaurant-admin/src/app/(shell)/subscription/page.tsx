"use client";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import type { Plan } from "@repo/types";
import { Badge, Button, Card, Dialog, PageHeader, StatusBadge } from "@repo/ui";
import { api, usePlatform } from "@repo/live";
import { useStore } from "@/lib/store";
import { money } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useAdmin } from "@/components/shell/admin-context";

const FEATURE_LABEL: Record<string, string> = { inventory: "Inventory & recipes", waiterApp: "Waiter app & accounts", onlinePayments: "Online payments", advancedReports: "Advanced reports", customBranding: "White-label (no “Powered by”)" };
const lim = (n: number) => (n >= 999 ? "Unlimited" : String(n));
function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const un = limit >= 999, pct = un ? 0 : Math.min(100, (used / limit) * 100);
  return <div><div className="flex justify-between"><span>{label}</span><span className="tabular-nums text-ink-2">{used} / {un ? "Unlimited" : limit}</span></div><div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className={pct >= 90 ? "h-full rounded-full bg-warn" : "h-full rounded-full bg-accent"} style={{ width: `${pct}%` }} /></div></div>;
}
export default function SubscriptionPage() {
  const tenant = useStore((s) => s.tenant), changePlan = useStore((s) => s.changePlan), { isOwner } = useAdmin(), platform = usePlatform(), [plans, setPlans] = useState<Plan[]>([]), [target, setTarget] = useState<Plan | null>(null), [busy, setBusy] = useState(false);
  useEffect(() => { void (async () => { const r = await api<Plan[]>("/api/public/plans"); if (r.ok) setPlans(r.data); })(); }, []);
  if (!tenant) return null;
  if (!isOwner) return <p className="text-ink-2">Only the owner can manage the subscription.</p>;
  const cur = tenant.plan, end = tenant.status === "TRIAL" ? tenant.trialEnds : tenant.periodEnds, days = end ? Math.ceil((end - Date.now()) / 864e5) : null;
  const confirm = async () => { if (!target) return; setBusy(true); const ok = await changePlan(target.id); setBusy(false); if (ok) { toast(`Switched to ${target.name}`); setTarget(null); } };
  return (
    <>
      <PageHeader title="Subscription" description={`Your ${platform.name} plan and limits. This is separate from your restaurant’s sales.`} />
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card title="Current plan" aside={<StatusBadge status={tenant.status} />}><p className="text-kpi font-semibold">{cur.name}</p><p className="text-ink-2">{money(cur.price)} per {cur.cycleDays === 30 ? "month" : `${cur.cycleDays} days`}</p>
          {end && days !== null && <p className="mt-2 font-semibold">{days > 0 ? `${days} day${days === 1 ? "" : "s"} left` : "Ended"} <span className="font-normal text-ink-2">· {tenant.status === "TRIAL" ? "trial ends" : "paid until"} {new Date(end).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</span></p>}
          <ul className="mt-3 grid gap-1 text-ink-2 sm:grid-cols-2">{Object.entries(cur.features).map(([k, v]) => <li key={k} className={v ? "flex gap-2" : "flex gap-2 line-through opacity-60"}><Check size={14} className="mt-1 flex-none" aria-hidden />{FEATURE_LABEL[k]}</li>)}</ul></Card>
        <Card title="Usage"><div className="space-y-4"><Meter label="Branches" used={tenant.usage.branches} limit={cur.branches} /><Meter label="Staff accounts" used={tenant.usage.staff} limit={cur.staff} /><Meter label="Tables" used={tenant.usage.tables} limit={cur.tables} /><Meter label="Dishes" used={tenant.usage.products} limit={cur.products} /></div></Card>
      </div>
      <h2 className="mb-3 text-section font-semibold">Change plan</h2>
      <div className="grid gap-4 md:grid-cols-3">{plans.map((p) => (
        <section key={p.id} className="rounded-card border bg-surface p-5" style={{ borderColor: p.id === cur.id ? "var(--accent)" : "var(--border)" }}>
          <div className="flex items-center justify-between"><h3 className="text-card font-semibold">{p.name}</h3>{p.id === cur.id && <Badge tone="ok" icon={Check}>Current</Badge>}</div><p className="my-2 text-kpi font-semibold">{money(p.price)}<span className="text-sm font-normal text-ink-2"> /{p.cycleDays === 30 ? "month" : `${p.cycleDays} days`}</span></p>
          <ul className="mb-4 space-y-1 text-ink-2"><li>{lim(p.branches)} branches</li><li>{lim(p.staff)} staff accounts</li><li>{lim(p.tables)} tables</li><li>{lim(p.products)} dishes</li>{Object.entries(p.features).filter(([, v]) => v).map(([k]) => <li key={k}>{FEATURE_LABEL[k]}</li>)}</ul>
          {p.id === cur.id ? <Button disabled>Current plan</Button> : <Button variant="primary" onClick={() => setTarget(p)}>{p.price > cur.price ? "Upgrade" : "Switch"} to {p.name}</Button>}</section>))}</div>
      <Dialog open={!!target} onClose={() => setTarget(null)} title={target ? `Switch to ${target.name}?` : ""} footer={<><Button onClick={() => setTarget(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={confirm}>{busy ? "Switching…" : "Confirm change"}</Button></>}>
        {target && <><p>You’ll move from {cur.name} to {target.name} at {money(target.price)} per {target.cycleDays === 30 ? "month" : `${target.cycleDays} days`}.</p><p className="text-xs text-ink-2">If you’re using more than the new plan allows, the platform will block the change and tell you what to reduce first. Development build: billing proration isn’t simulated.</p></>}
      </Dialog>
    </>
  );
}
