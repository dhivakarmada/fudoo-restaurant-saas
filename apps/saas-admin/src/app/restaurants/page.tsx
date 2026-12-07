"use client";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { Button, DataTable, Dialog, PageHeader, SearchField, SelectField, StatusBadge, StatusTabs, TextField, type Column } from "@repo/ui";
import { api } from "@repo/live";
import { toast } from "@/lib/toast";
import { useStore, type Restaurant } from "@/lib/store";

const TABS: [string, string][] = [["ALL", "All"], ["ACTIVE", "Active"], ["TRIAL", "Trial"], ["SUSPENDED", "Suspended"], ["INACTIVE", "Inactive"], ["EXPIRED", "Expired"]];
export default function RestaurantsPage() {
  const { restaurants, plans, post } = useStore();
  const [tab, setTab] = useState("ALL"), [q, setQ] = useState(""), [sel, setSel] = useState<string | null>(null), [confirm, setConfirm] = useState<"SUSPEND" | "DEACTIVATE" | null>(null), [days, setDays] = useState("14");
  const [add, setAdd] = useState<{ name: string; ownerName: string; email: string; phone: string; city: string; planId: string } | null>(null), [errs, setErrs] = useState<Record<string, string>>({}), [created, setCreated] = useState<{ email: string; tempPassword: string } | null>(null), [code, setCode] = useState<{ code: string; exp: number; email: string } | null>(null);
  const rows = useMemo(() => restaurants.filter((r) => (tab === "ALL" || r.status === tab) && `${r.name} ${r.owner} ${r.city}`.toLowerCase().includes(q.toLowerCase())), [restaurants, tab, q]);
  const r = restaurants.find((x) => x.id === sel);
  const create = async () => {
    if (!add) return; const e: Record<string, string> = {};
    if (add.name.trim().length < 2) e.name = "Enter the restaurant name."; if (add.ownerName.trim().length < 2) e.ownerName = "Enter the owner’s name."; if (!/^\S+@\S+\.\S+$/.test(add.email)) e.email = "Enter a valid email."; if (add.city.trim().length < 2) e.city = "Enter the city."; if (add.phone.replace(/\D/g, "").length < 10) e.phone = "Enter the owner’s 10-digit mobile number.";
    setErrs(e); if (Object.keys(e).length) return;
    const res = await post("restaurants/create", add, "Restaurant onboarded"); if (res) { setCreated((res as unknown as { created: { email: string; tempPassword: string } }).created); setAdd(null); }
  };
  const cols: Column<Restaurant>[] = [
    { key: "n", header: "Restaurant", sort: (x) => x.name, cell: (x) => <div><b>{x.name}</b><p className="text-xs text-ink-2">{x.owner} · {x.city}</p></div> }, { key: "p", header: "Plan", sort: (x) => x.planId, cell: (x) => <span className="capitalize">{plans.find((p) => p.id === x.planId)?.name ?? x.planId}</span> },
    { key: "u", header: "Usage", cell: (x) => <span className="text-ink-2">{x.branches} br · {x.staff} staff · {x.tables} tables</span> }, { key: "s", header: "Status", cell: (x) => <StatusBadge status={x.status} /> }, { key: "j", header: "Joined", sort: (x) => x.joined, cell: (x) => x.joined },
  ];
  const issue = async () => { if (!r) return; const x = await api<{ code: string; expiresAt: number; email: string }>("/api/platform/admin/restaurants/reset-code", { id: r.id }); if (x.ok) setCode({ code: x.data.code, exp: x.data.expiresAt, email: x.data.email }); else toast(x.message, "bad"); };
  const act = async (a: "SUSPEND" | "DEACTIVATE" | "ACTIVATE") => { if (!r) return; await post("restaurants/status", { id: r.id, action: a }, a === "ACTIVATE" ? `${r.name} is active again` : `${r.name} ${a === "SUSPEND" ? "suspended" : "deactivated"}. Its apps are blocked now.`); setConfirm(null); };
  return (
    <>
      <PageHeader title="Restaurants" description="Onboard, suspend and manage restaurant workspaces. Status changes block or restore that restaurant’s apps immediately." actions={<><SearchField value={q} onChange={setQ} placeholder="Search restaurants" /><Button variant="primary" onClick={() => { setErrs({}); setAdd({ name: "", ownerName: "", email: "", phone: "", city: "", planId: plans.find((p) => p.active)?.id ?? "" }); }}><Plus size={16} aria-hidden />Onboard restaurant</Button></>} />
      <StatusTabs value={tab} onChange={setTab} tabs={TABS.map(([id, label]) => ({ id, label, count: id === "ALL" ? restaurants.length : restaurants.filter((x) => x.status === id).length }))} />
      <DataTable rows={rows} columns={cols} rowKey={(x) => x.id} onRowClick={(x) => { setSel(x.id); setConfirm(null); }} emptyText="No restaurants match." />
      <Dialog side open={!!r} onClose={() => { setSel(null); setConfirm(null); }} title={r?.name ?? ""} footer={r && !confirm && (r.status === "SUSPENDED" || r.status === "INACTIVE" ? <Button variant="primary" onClick={() => act("ACTIVATE")}>Reactivate</Button> : <><Button onClick={() => setConfirm("SUSPEND")}>Suspend</Button><Button onClick={() => setConfirm("DEACTIVATE")}>Deactivate</Button></>)}>
        {r && <><StatusBadge status={r.status} /><dl className="grid grid-cols-2 gap-4">{[["Owner", r.owner], ["Email", r.email], ["City", r.city], ["Branches", String(r.branches)], ["Staff accounts", String(r.staff)], ["Tables", String(r.tables)], ["Joined", r.joined], ...(r.trialEnds ? [["Trial ends", r.trialEnds]] : []), ...(r.periodEnds ? [["Paid until", r.periodEnds]] : [])].map(([k, v]) => <div key={k}><dt className="text-xs text-ink-2">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}</dl>
          {confirm && <div className="rounded-card bg-warn-bg p-3 text-warn"><p className="font-semibold">{confirm === "SUSPEND" ? "Suspend this restaurant?" : "Deactivate this restaurant?"}</p><p>Staff apps stop working and the customer menu closes until it’s reactivated. Data is kept.</p><div className="mt-2 flex gap-2"><Button variant="primary" onClick={() => act(confirm)}>Confirm</Button><Button onClick={() => setConfirm(null)}>Cancel</Button></div></div>}
          <div className="space-y-2 border-t border-line pt-4"><p className="font-semibold">Owner locked out?</p><p className="text-xs text-ink-2">Issue a one-time 6-digit backup code (valid 15 minutes). Give it to the owner by phone after you’ve verified who they are.</p><Button onClick={issue}>Generate backup code</Button></div>
          <div className="space-y-3 border-t border-line pt-4"><SelectField label="Plan" value={r.planId} onChange={(e) => void post("restaurants/plan", { id: r.id, planId: e.target.value }, "Plan changed")} options={plans.map((p) => ({ value: p.id, label: p.name }))} />
            <div className="flex items-end gap-2"><div className="flex-1"><TextField label="Extend trial / paid period (days)" type="number" value={days} onChange={(e) => setDays(e.target.value)} /></div><Button className="h-9" onClick={() => void post("restaurants/extend", { id: r.id, days: Number(days) }, `Extended by ${days} days`)}>Extend</Button></div></div></>}
      </Dialog>
      <Dialog open={!!add} onClose={() => setAdd(null)} title="Onboard restaurant" footer={<><Button onClick={() => setAdd(null)}>Cancel</Button><Button variant="primary" onClick={create}>Create workspace</Button></>}>
        {add && <><TextField label="Restaurant name" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} error={errs.name} /><TextField label="Owner name" value={add.ownerName} onChange={(e) => setAdd({ ...add, ownerName: e.target.value })} error={errs.ownerName} /><TextField label="Owner email" type="email" value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} error={errs.email} /><TextField label="Owner mobile number" inputMode="tel" value={add.phone} onChange={(e) => setAdd({ ...add, phone: e.target.value })} error={errs.phone} hint="Used only for password recovery. Stored as a one-way hash." /><TextField label="City" value={add.city} onChange={(e) => setAdd({ ...add, city: e.target.value })} error={errs.city} />
          <SelectField label="Plan" value={add.planId} onChange={(e) => setAdd({ ...add, planId: e.target.value })} options={plans.filter((p) => p.active).map((p) => ({ value: p.id, label: p.name }))} hint="Starts with the plan’s free trial." /></>}
      </Dialog>
      <Dialog open={!!code} onClose={() => setCode(null)} title="Backup code" footer={<Button variant="primary" onClick={() => setCode(null)}>Done</Button>}>{code && <><p>For <b>{code.email}</b>. The owner enters it on the sign-in help page together with their email.</p><p className="rounded-card bg-surface-2 py-4 text-center font-mono text-4xl font-bold tracking-[0.3em]">{code.code}</p><p className="text-xs text-ink-2">Works once and expires at {new Date(code.exp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })}. A new code cancels this one.</p></>}</Dialog>
      <Dialog open={!!created} onClose={() => setCreated(null)} title="Workspace created" footer={<Button variant="primary" onClick={() => setCreated(null)}>Done</Button>}>
        {created && <><p>Share these owner login details. The password is shown once; the owner must choose their own at first sign-in.</p><dl className="rounded-card bg-surface-2 p-3"><dt className="text-xs text-ink-2">Email</dt><dd className="font-semibold">{created.email}</dd><dt className="mt-2 text-xs text-ink-2">Temporary password</dt><dd className="font-mono text-lg font-semibold">{created.tempPassword}</dd></dl></>}
      </Dialog>
    </>
  );
}
