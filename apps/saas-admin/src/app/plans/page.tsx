"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import type { Plan, PlanFeatures } from "@repo/types";
import { Button, CheckField, Dialog, PageHeader, Switch, TextField } from "@repo/ui";
import { useStore } from "@/lib/store";
import { money } from "@/lib/format";

const FEATURES: [keyof PlanFeatures, string][] = [["inventory", "Inventory & recipes"], ["waiterApp", "Waiter app & accounts"], ["onlinePayments", "Online payments"], ["advancedReports", "Advanced reports"], ["customBranding", "White-label (no “Powered by”)"]];
const lim = (n: number) => (n >= 999 ? "Unlimited" : String(n));
type Draft = Record<"price" | "cycleDays" | "trialDays" | "branches" | "staff" | "tables" | "products", string> & { id?: string; name: string; tagline: string; features: PlanFeatures; active: boolean; highlight: boolean };
const toDraft = (p: Plan): Draft => ({ id: p.id, name: p.name, tagline: p.tagline, price: String(p.price), cycleDays: String(p.cycleDays), trialDays: String(p.trialDays), branches: String(p.branches), staff: String(p.staff), tables: String(p.tables), products: String(p.products), features: { ...p.features }, active: p.active, highlight: p.highlight });
const blank = (): Draft => ({ name: "", tagline: "", price: "", cycleDays: "30", trialDays: "14", branches: "1", staff: "5", tables: "15", products: "50", features: { inventory: false, waiterApp: false, onlinePayments: false, advancedReports: false, customBranding: false }, active: true, highlight: false });

export default function PlansPage() {
  const { plans, restaurants, post } = useStore();
  const [d, setD] = useState<Draft | null>(null), [errs, setErrs] = useState<Record<string, string>>({}), [del, setDel] = useState<Plan | null>(null);
  const save = async () => {
    if (!d) return; const e: Record<string, string> = {}, n = (v: string) => Number(v);
    if (d.name.trim().length < 2) e.name = "Enter the plan name."; if (d.price === "" || !(n(d.price) >= 0)) e.price = "Enter a price (0 or more).";
    (["cycleDays", "branches", "staff", "tables", "products"] as const).forEach((k) => { if (!Number.isInteger(n(d[k])) || n(d[k]) < 1) e[k] = "Whole number, 1 or more."; }); if (!Number.isInteger(n(d.trialDays)) || n(d.trialDays) < 0) e.trialDays = "Whole number, 0 or more.";
    setErrs(e); if (Object.keys(e).length) return;
    const ok = await post("plans/save", { plan: { ...d, price: n(d.price), cycleDays: n(d.cycleDays), trialDays: n(d.trialDays), branches: n(d.branches), staff: n(d.staff), tables: n(d.tables), products: n(d.products) } }, d.id ? `${d.name} updated` : `${d.name} created`); if (ok) setD(null);
  };
  const f = (k: keyof Draft, label: string, type = "number") => d && <TextField label={label} type={type} value={String(d[k])} onChange={(e) => setD({ ...d, [k]: e.target.value } as Draft)} error={errs[k as string]} />;
  return (
    <>
      <PageHeader title="Plans" description="Prices, limits and features. The platform enforces these limits for every restaurant on the plan." actions={<Button variant="primary" onClick={() => { setErrs({}); setD(blank()); }}><Plus size={16} aria-hidden />Add plan</Button>} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{plans.map((p) => (
        <section key={p.id} className="rounded-card border border-line bg-surface p-5">
          <div className="flex items-center justify-between"><h2 className="text-card font-semibold">{p.name}{p.highlight && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">Popular</span>}</h2><Switch checked={p.active} label={`${p.name} available to new restaurants`} onChange={(v) => void post("plans/save", { plan: { ...p, active: v } }, `${p.name} ${v ? "is available" : "is hidden from new sign-ups"}`)} /></div>
          <p className="my-2 text-kpi font-semibold">{money(p.price)}<span className="text-sm font-normal text-ink-2"> /{p.cycleDays} days</span></p>
          <ul className="mb-3 space-y-1 text-ink-2"><li>Free trial: {p.trialDays} days</li><li>Branches: {lim(p.branches)}</li><li>Staff accounts: {lim(p.staff)}</li><li>Tables: {lim(p.tables)}</li><li>Dishes: {lim(p.products)}</li></ul>
          <p className="mb-3 text-xs text-ink-2">{FEATURES.filter(([k]) => p.features[k]).map(([, l]) => l).join(" · ") || "Core ordering only"}</p>
          <p className="mb-3 text-xs text-ink-2">{restaurants.filter((r) => r.planId === p.id).length} restaurants on this plan</p>
          <div className="flex gap-2"><Button onClick={() => { setErrs({}); setD(toDraft(p)); }}>Edit plan</Button><Button onClick={() => setDel(p)}>Delete</Button></div></section>))}</div>
      <Dialog open={!!d} onClose={() => setD(null)} title={d?.id ? `Edit ${d.name}` : "Add plan"} footer={<><Button onClick={() => setD(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save plan</Button></>}>
        {d && <><TextField label="Plan name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} error={errs.name} /><TextField label="Tagline" optional value={d.tagline} onChange={(e) => setD({ ...d, tagline: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">{f("price", "Price (₹)")}{f("cycleDays", "Billing period (days)")}{f("trialDays", "Free trial (days)")}</div>
          <p className="text-[13px] font-semibold text-ink-2">Limits (use 999 for unlimited)</p><div className="grid grid-cols-2 gap-3">{f("branches", "Branches")}{f("staff", "Staff accounts")}{f("tables", "Tables")}{f("products", "Dishes")}</div>
          <p className="text-[13px] font-semibold text-ink-2">Features</p><div className="space-y-2">{FEATURES.map(([k, l]) => <CheckField key={k} label={l} checked={d.features[k]} onChange={(v) => setD({ ...d, features: { ...d.features, [k]: v } })} />)}</div>
          <CheckField label="Available to new restaurants" checked={d.active} onChange={(v) => setD({ ...d, active: v })} /><CheckField label="Highlight as “Most popular” on the website" checked={d.highlight} onChange={(v) => setD({ ...d, highlight: v })} /></>}
      </Dialog>
      <Dialog open={!!del} onClose={() => setDel(null)} title="Delete this plan?" footer={<><Button onClick={() => setDel(null)}>Keep plan</Button><Button variant="primary" onClick={async () => { if (del && (await post("plans/delete", { id: del.id }, `${del.name} deleted`))) setDel(null); }}>Delete plan</Button></>}>
        <p>{del?.name} will be removed from the website. A plan that restaurants are using can’t be deleted. Deactivate it instead.</p>
      </Dialog>
    </>
  );
}
