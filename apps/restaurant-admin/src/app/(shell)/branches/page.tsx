"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, CheckField, Dialog, KpiStrip, PageHeader, SelectField, Skeleton, StatusBadge, Switch, TextField } from "@repo/ui";
import { newId, useStore, type Branch } from "@/lib/store";
import { useDashboard } from "@/hooks/use-dashboard";
import { money } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useBranch } from "@/components/shell/branch-context";

const MODE = { DINE_IN: "Dine-in", TAKEAWAY: "Takeaway" } as const;
export default function BranchesPage() {
  const branches = useStore((s) => s.branches) ?? [], tables = useStore((s) => s.tables) ?? [], tenant = useStore((s) => s.tenant), save = useStore((s) => s.save), router = useRouter(), { setBranchId } = useBranch(), q = useDashboard("all", "today");
  const [d, setD] = useState<Branch | null>(null), [errs, setErrs] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  const isEdit = !!d && branches.some((b) => b.id === d.id), limit = tenant?.plan.branches ?? 1, atLimit = branches.length >= limit;
  const submit = async () => {
    if (!d) return; const e: Record<string, string> = {};
    if (d.name.trim().length < 2) e.name = "Enter the branch name."; else if (branches.some((b) => b.id !== d.id && b.name.toLowerCase() === d.name.trim().toLowerCase())) e.name = "This branch exists.";
    if (d.address.trim().length < 6) e.address = "Enter the full address."; if (!/^[+\d][\d\s-]{6,}$/.test(d.phone)) e.phone = "Enter a valid phone number."; if (d.modes.length === 0) e.modes = "Choose at least one service mode.";
    setErrs(e); if (Object.keys(e).length) return; setBusy(true); const ok = await save("branches", { ...d, name: d.name.trim(), address: d.address.trim() }); setBusy(false); if (ok) { toast(isEdit ? "Branch updated" : "Branch added"); setD(null); }
  };
  const k = q.data?.kpis;
  return (
    <>
      <PageHeader title="Branches" description={`${branches.length} of ${limit >= 999 ? "unlimited" : limit} branches on your ${tenant?.plan.name} plan.`} actions={<Button variant="primary" onClick={() => { setErrs({}); setD({ id: newId(), name: "", address: "", phone: "", timezone: "Asia/Kolkata", modes: ["DINE_IN", "TAKEAWAY"], active: true }); }}><Plus size={16} aria-hidden />Add branch</Button>} />
      {atLimit && <p className="mb-4 rounded-field bg-warn-bg px-3 py-2 text-warn">You’ve reached your plan’s branch limit. Adding another needs a plan upgrade (Subscription).</p>}
      <h2 className="mb-3 text-section font-semibold">All branches combined · today</h2>
      <div className="mb-8">{q.isPending || !k ? <Skeleton className="h-28" /> : <KpiStrip items={[{ label: "Revenue", value: money(k.revenue.value), note: "All branches" }, { label: "Orders", value: String(k.orders.value), note: "All branches" }, { label: "Average order", value: money(k.avgOrderValue.value), note: "All branches" }, { label: "Tables in use", value: `${k.activeTables.active} / ${k.activeTables.total}`, note: "Live" }, { label: "Pending", value: String(k.pendingOrders), note: "Waiting to be accepted" }]} />}</div>
      <h2 className="mb-3 text-section font-semibold">Each branch</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{branches.map((b) => { const s = q.data?.byBranch.find((x) => x.id === b.id); return (
        <section key={b.id} className="rounded-card border border-line bg-surface p-5">
          <div className="flex items-start justify-between gap-2"><h3 className="text-card font-semibold">{b.name}</h3><StatusBadge status={b.active ? "ACTIVE" : "INACTIVE"} /></div>
          <p className="mt-2 text-ink-2">{b.address}</p><p className="text-ink-2">{b.phone}</p><p className="mt-2 text-xs text-ink-2">{b.modes.map((m) => MODE[m]).join(" · ")} · {tables.filter((t) => t.branchId === b.id).length} tables</p>
          {s && <p className="mt-2 font-semibold">{money(s.revenue)} <span className="font-normal text-ink-2">· {s.orders} orders today</span></p>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><div className="flex gap-2"><Button onClick={() => { setErrs({}); setD(b); }}>Edit</Button><Button onClick={() => { setBranchId(b.id); router.push("/dashboard"); }}>Dashboard</Button><Button onClick={() => { setBranchId(b.id); router.push("/menu"); }}>Menu</Button></div>
            <div className="flex items-center gap-2 text-xs text-ink-2">Open<Switch checked={b.active} label={`${b.name} open for orders`} onChange={async (v) => { if (await save("branches", { ...b, active: v })) toast(`${b.name} ${v ? "opened" : "closed"} for orders`); }} /></div></div>
        </section>); })}</div>
      <Dialog open={!!d} onClose={() => setD(null)} title={isEdit ? "Edit branch" : "Add branch"} footer={<><Button onClick={() => setD(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={submit}>{busy ? "Saving…" : "Save branch"}</Button></>}>
        {d && <><TextField label="Branch name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} error={errs.name} /><TextField label="Address" value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} error={errs.address} /><TextField label="Phone" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} error={errs.phone} />
          <SelectField label="Timezone" value={d.timezone} onChange={(e) => setD({ ...d, timezone: e.target.value })} options={["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London"]} />
          <div><p className="mb-1 text-[13px] font-medium">Service modes</p><div className="space-y-2">{(["DINE_IN", "TAKEAWAY"] as const).map((m) => <CheckField key={m} label={MODE[m]} checked={d.modes.includes(m)} onChange={(v) => setD({ ...d, modes: v ? [...d.modes, m] : d.modes.filter((x) => x !== m) })} />)}</div>{errs.modes && <p className="mt-1 text-xs text-bad">{errs.modes}</p>}</div></>}
      </Dialog>
    </>
  );
}
