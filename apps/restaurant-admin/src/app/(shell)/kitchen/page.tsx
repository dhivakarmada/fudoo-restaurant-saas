"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button, Dialog, EmptyState, PageHeader, StatusBadge, Switch, TextField } from "@repo/ui";
import { useLive } from "@repo/live";
import { newId, useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { useBranch } from "@/components/shell/branch-context";
import { MenuBranchPicker, useMenuBranch } from "@/components/shell/menu-branch";

export default function KitchenPage() {
  const allSt = useStore((s) => s.stations) ?? [], allProd = useStore((s) => s.products) ?? [], save = useStore((s) => s.save), { branchId } = useBranch(), { orders } = useLive(branchId === "all" ? "" : branchId), mb = useMenuBranch(), stations = allSt.filter((s) => s.branchId === mb.branchId), products = allProd.filter((p) => p.branchId === mb.branchId);
  const [open, setOpen] = useState(false), [name, setName] = useState(""), [err, setErr] = useState("");
  const live = orders.filter((o) => ["CONFIRMED", "PREPARING", "PARTIALLY_READY"].includes(o.status)).length;
  const add = async () => {
    const n = name.trim(); if (n.length < 2) return setErr("Enter a station name."); if (stations.some((s) => s.name.toLowerCase() === n.toLowerCase())) return setErr("A station with this name exists.");
    if (await save("stations", { id: newId(), branchId: mb.branchId, name: n, active: true })) { toast(`${n} added`); setOpen(false); setName(""); setErr(""); }
  };
  return (
    <>
      <PageHeader title="Kitchen" description={`Stations decide where each dish is prepared. ${live} orders are being prepared now. Chefs work from the Kitchen display app.`} actions={<Button variant="primary" onClick={() => setOpen(true)}><Plus size={16} aria-hidden />Add station</Button>} />
      <MenuBranchPicker m={mb} />{stations.length === 0 ? <EmptyState title="No stations yet" text="Add a station, then assign dishes to it from Menu." /> :
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{stations.map((s) => { const items = products.filter((p) => p.stationId === s.id); return (
          <section key={s.id} className="rounded-card border border-line bg-surface p-5"><div className="flex items-center justify-between gap-2"><h3 className="text-card font-semibold">{s.name}</h3><div className="flex items-center gap-2"><StatusBadge status={s.active ? "ACTIVE" : "INACTIVE"} /><Switch checked={s.active} label={`${s.name} active`} onChange={async (v) => { if (await save("stations", { ...s, active: v })) toast(`${s.name} ${v ? "activated" : "deactivated"}`); }} /></div></div>
            <p className="mt-1 text-xs text-ink-2">{items.length} dishes assigned</p><ul className="mt-3 space-y-1">{items.slice(0, 5).map((p) => <li key={p.id} className="text-ink-2">{p.name}</li>)}{items.length > 5 && <li className="text-xs text-muted">+{items.length - 5} more</li>}{items.length === 0 && <li className="text-ink-2">No dishes assigned.</li>}</ul></section>); })}</div>}
      <Dialog open={open} onClose={() => setOpen(false)} title="Add station" footer={<><Button onClick={() => setOpen(false)}>Cancel</Button><Button variant="primary" onClick={add}>Add station</Button></>}><TextField label="Station name" value={name} onChange={(e) => setName(e.target.value)} error={err} placeholder="e.g. Grill station" /></Dialog>
    </>
  );
}
