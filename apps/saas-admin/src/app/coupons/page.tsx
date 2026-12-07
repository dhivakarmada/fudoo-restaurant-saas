"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Badge, Button, CheckField, DataTable, Dialog, EmptyState, PageHeader, SelectField, Switch, TextField, type Column } from "@repo/ui";
import { useStore, type Coupon } from "@/lib/store";
import { money } from "@/lib/format";

type Draft = { id?: string; code: string; type: "PERCENT" | "FLAT"; value: string; maxUses: string; expires: string; plans: string[]; active: boolean };
const blank = (): Draft => ({ code: "", type: "PERCENT", value: "", maxUses: "100", expires: "", plans: [], active: true });
export default function CouponsPage() {
  const { coupons, plans, post } = useStore();
  const [d, setD] = useState<Draft | null>(null), [errs, setErrs] = useState<Record<string, string>>({}), [del, setDel] = useState<Coupon | null>(null);
  const save = async () => {
    if (!d) return; const e: Record<string, string> = {}, v = Number(d.value);
    if (!/^[A-Za-z0-9]{3,20}$/.test(d.code)) e.code = "3–20 letters or numbers, no spaces."; if (!(v > 0) || (d.type === "PERCENT" && v > 100)) e.value = d.type === "PERCENT" ? "Enter 1–100." : "Enter an amount above 0.";
    if (!Number.isInteger(Number(d.maxUses)) || Number(d.maxUses) < 1) e.maxUses = "Whole number, 1 or more."; setErrs(e); if (Object.keys(e).length) return;
    const ok = await post("coupons/save", { coupon: { ...d, value: v, maxUses: Number(d.maxUses) } }, d.id ? "Coupon updated" : "Coupon created"); if (ok) setD(null);
  };
  const cols: Column<Coupon>[] = [
    { key: "c", header: "Code", sort: (c) => c.code, cell: (c) => <b className="font-mono">{c.code}</b> }, { key: "v", header: "Discount", cell: (c) => (c.type === "PERCENT" ? `${c.value}% off` : `${money(c.value)} off`) },
    { key: "u", header: "Used", sort: (c) => c.used, cell: (c) => `${c.used} / ${c.maxUses}` }, { key: "e", header: "Expires", cell: (c) => c.expires || "Never" }, { key: "p", header: "Plans", cell: (c) => (c.plans.length ? c.plans.map((p) => plans.find((x) => x.id === p)?.name ?? p).join(", ") : "All plans") },
    { key: "a", header: "Status", cell: (c) => <div className="flex items-center gap-2"><Switch checked={c.active} label={`${c.code} active`} onChange={(v) => void post("coupons/save", { coupon: { ...c, active: v } }, `${c.code} ${v ? "activated" : "deactivated"}`)} /><Badge tone={c.active ? "ok" : "bad"}>{c.active ? "Active" : "Off"}</Badge></div> },
    { key: "x", header: "", align: "right", cell: (c) => <div className="flex justify-end gap-2"><Button onClick={() => { setErrs({}); setD({ id: c.id, code: c.code, type: c.type, value: String(c.value), maxUses: String(c.maxUses), expires: c.expires, plans: c.plans, active: c.active }); }}>Edit</Button><Button onClick={() => setDel(c)}>Delete</Button></div> },
  ];
  return (
    <>
      <PageHeader title="Coupons" description="Discount codes customers can use when buying a plan on the website." actions={<Button variant="primary" onClick={() => { setErrs({}); setD(blank()); }}><Plus size={16} aria-hidden />Add coupon</Button>} />
      {coupons.length === 0 ? <EmptyState title="No coupons yet" text="Create a code to offer a percentage or fixed discount on a plan." /> : <DataTable rows={coupons} columns={cols} rowKey={(c) => c.id} />}
      <Dialog open={!!d} onClose={() => setD(null)} title={d?.id ? "Edit coupon" : "Add coupon"} footer={<><Button onClick={() => setD(null)}>Cancel</Button><Button variant="primary" onClick={save}>Save coupon</Button></>}>
        {d && <><TextField label="Code" value={d.code} onChange={(e) => setD({ ...d, code: e.target.value.toUpperCase() })} error={errs.code} placeholder="LAUNCH25" />
          <div className="grid grid-cols-2 gap-3"><SelectField label="Type" value={d.type} onChange={(e) => setD({ ...d, type: e.target.value as Draft["type"] })} options={[{ value: "PERCENT", label: "Percentage off" }, { value: "FLAT", label: "Fixed amount off (₹)" }]} /><TextField label={d.type === "PERCENT" ? "Percent" : "Amount (₹)"} type="number" value={d.value} onChange={(e) => setD({ ...d, value: e.target.value })} error={errs.value} /></div>
          <div className="grid grid-cols-2 gap-3"><TextField label="Max uses" type="number" value={d.maxUses} onChange={(e) => setD({ ...d, maxUses: e.target.value })} error={errs.maxUses} /><TextField label="Expires on" optional type="date" value={d.expires} onChange={(e) => setD({ ...d, expires: e.target.value })} /></div>
          <div><p className="mb-1 text-[13px] font-medium">Applies to <span className="font-normal text-muted">(none ticked = all plans)</span></p><div className="space-y-2">{plans.map((p) => <CheckField key={p.id} label={p.name} checked={d.plans.includes(p.id)} onChange={(v) => setD({ ...d, plans: v ? [...d.plans, p.id] : d.plans.filter((x) => x !== p.id) })} />)}</div></div></>}
      </Dialog>
      <Dialog open={!!del} onClose={() => setDel(null)} title="Delete this coupon?" footer={<><Button onClick={() => setDel(null)}>Keep coupon</Button><Button variant="primary" onClick={async () => { if (del && (await post("coupons/delete", { id: del.id }, `${del.code} deleted`))) setDel(null); }}>Delete</Button></>}><p>{del?.code} will stop working immediately. Past purchases are unaffected.</p></Dialog>
    </>
  );
}
