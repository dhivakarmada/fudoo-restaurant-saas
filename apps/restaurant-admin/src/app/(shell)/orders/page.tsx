"use client";
import { useMemo, useState } from "react";
import { Button, DataTable, Dialog, EmptyState, PageHeader, SearchField, SelectField, Skeleton, StatusBadge, StatusTabs, TextAreaField, type Column } from "@repo/ui";
import type { FullStatus, LiveOrder } from "@repo/types";
import { api, clock, useLive } from "@repo/live";
import { money } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useBranch } from "@/components/shell/branch-context";

const TABS: { id: string; label: string; s?: FullStatus[] }[] = [
  { id: "all", label: "All" }, { id: "new", label: "New", s: ["PENDING_CONFIRMATION"] }, { id: "confirmed", label: "Confirmed", s: ["CONFIRMED"] }, { id: "preparing", label: "Preparing", s: ["PREPARING", "PARTIALLY_READY"] },
  { id: "ready", label: "Ready", s: ["READY", "OUT_FOR_DELIVERY"] }, { id: "completed", label: "Completed", s: ["COMPLETED"] }, { id: "cancelled", label: "Cancelled", s: ["CANCELLED", "REJECTED"] },
];
type Act = "accept" | "reject" | "cancel" | "complete";
export default function OrdersPage() {
  const { branchId, branches } = useBranch(), { orders, loading } = useLive(branchId === "all" ? "" : branchId);
  const [tab, setTab] = useState("all"), [q, setQ] = useState(""), [type, setType] = useState("ALL"), [selId, setSelId] = useState<string | null>(null), [target, setTarget] = useState<"reject" | "cancel" | null>(null), [reason, setReason] = useState(""), [rErr, setRErr] = useState("");
  const inTab = (o: LiveOrder, id: string) => { const t = TABS.find((x) => x.id === id); return !t?.s || t.s.includes(o.status); };
  const rows = useMemo(() => orders.filter((o) => inTab(o, tab) && (type === "ALL" || o.type === type) && `${o.number} ${o.customer} ${o.where} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase().includes(q.toLowerCase())), [orders, tab, type, q]);
  const sel = orders.find((o) => o.id === selId), [phone, setPhone] = useState("");
  const close = () => { setPhone(""); setSelId(null); setTarget(null); setReason(""); setRErr(""); };
  const run = async (a: Act, body: unknown = {}) => { if (!sel) return false; const r = await api(`/api/orders/${sel.id}/${a}`, body); if (!r.ok) { toast(r.message, "bad"); return false; } toast(`Order ${sel.number} updated`); return true; };
  const confirmReason = async () => { if (!target) return; if (reason.trim().length < 3) { setRErr("Add a short reason."); return; } if (await run(target, { reason: reason.trim() })) { setTarget(null); setReason(""); setRErr(""); } };
  const bn = (id: string) => branches.find((b) => b.id === id)?.name ?? "";
  const cols: Column<LiveOrder>[] = [
    { key: "n", header: "Order", cell: (o) => <b>{o.number}</b>, sort: (o) => o.number }, { key: "t", header: "Time", cell: (o) => clock(o.createdAt), sort: (o) => o.createdAt },
    ...(branchId === "all" && branches.length > 1 ? [{ key: "b", header: "Branch", cell: (o: LiveOrder) => bn(o.branchId) }] : []),
    { key: "ty", header: "Type", cell: (o) => (o.type === "DINE_IN" ? "Dine-in" : "Takeaway") }, { key: "w", header: "Table / Pickup", cell: (o) => o.where }, { key: "c", header: "Customer", cell: (o) => o.customer },
    { key: "i", header: "Items", cell: (o) => `${o.items.reduce((s, i) => s + i.qty, 0)} items` }, { key: "a", header: "Amount", align: "right", cell: (o) => money(o.total), sort: (o) => o.total },
    { key: "p", header: "Payment", cell: (o) => <StatusBadge status={o.payment} /> }, { key: "s", header: "Status", cell: (o) => <StatusBadge status={o.status} /> },
  ];
  const canCancel = sel && ["CONFIRMED", "PREPARING", "PARTIALLY_READY", "READY"].includes(sel.status);
  return (
    <>
      <PageHeader title="Orders" description="Accept, track and complete orders. Chefs, counter and waiters update them from their own screens." actions={<><SearchField value={q} onChange={setQ} placeholder="Search orders" /><div className="w-40"><SelectField label="" aria-label="Order type" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: "ALL", label: "All types" }, { value: "DINE_IN", label: "Dine-in" }, { value: "TAKEAWAY", label: "Takeaway" }]} /></div></>} />
      {loading ? <Skeleton className="h-64" /> : <>
        <StatusTabs value={tab} onChange={setTab} tabs={TABS.map((t) => ({ id: t.id, label: t.label, count: orders.filter((o) => inTab(o, t.id)).length }))} />
        {orders.length === 0 ? <EmptyState title="No orders yet" text="Orders from your QR codes and takeaway link appear here instantly." /> : <DataTable rows={rows} columns={cols} rowKey={(o) => o.id} onRowClick={(o) => setSelId(o.id)} emptyText="No orders match. Try another status or clear the search." />}</>}
      <Dialog side open={!!sel} onClose={close} title={sel ? `Order ${sel.number}` : ""} footer={sel && !target && <>
        {sel.status === "PENDING_CONFIRMATION" && <><Button variant="primary" onClick={() => run("accept")}>Accept order</Button><Button onClick={() => setTarget("reject")}>Reject</Button></>}
        {["READY", "OUT_FOR_DELIVERY"].includes(sel.status) && <Button variant="primary" onClick={() => run("complete")}>Complete order</Button>}
        {canCancel && <Button onClick={() => setTarget("cancel")}>Cancel order</Button>}
        {["COMPLETED", "CANCELLED", "REJECTED"].includes(sel.status) && <span className="text-xs text-ink-2">No further actions.</span>}</>}>
        {sel && <>
          <div className="flex flex-wrap items-center gap-2"><StatusBadge status={sel.status} /><StatusBadge status={sel.payment} /><span className="text-ink-2">{sel.where} · {sel.customer} · {clock(sel.createdAt)}</span></div>
          <div>{sel.items.map((i) => <div key={i.id} className="border-t border-line py-2 first:border-0"><div className="flex justify-between"><span>{i.qty} × {i.name}</span><span>{money(i.qty * i.unitPrice)}</span></div>{i.mods.length > 0 && <p className="text-xs text-ink-2">{i.mods.join(" · ")}</p>}{i.note && <p className="text-xs text-warn">Note: {i.note}</p>}</div>)}
            <div className="border-t border-line pt-2 text-ink-2"><div className="flex justify-between"><span>Subtotal</span><span>{money(sel.subtotal)}</span></div>{sel.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>−{money(sel.discount)}</span></div>}<div className="flex justify-between"><span>Tax</span><span>{money(sel.tax)}</span></div></div>
            <div className="flex justify-between border-t border-line pt-2 font-semibold"><span>Total</span><span>{money(sel.total)}</span></div></div>
          {sel.waiter && <p className="text-ink-2">Waiter: {sel.waiter}</p>}
          {sel.phoneMasked && <p className="flex items-center gap-2 text-ink-2">Customer phone: <b className="text-ink">{phone || sel.phoneMasked}</b>{!phone && <Button className="h-8" onClick={async () => { const r = await api<{ phone: string }>(`/api/orders/${sel.id}/reveal-phone`, {}); if (r.ok) setPhone(r.data.phone); else toast(r.message, "bad"); }}>Reveal</Button>}</p>}
          {target && <div className="space-y-3 rounded-card bg-surface-2 p-3"><TextAreaField label={`Reason for ${target === "reject" ? "rejecting" : "cancelling"}`} value={reason} onChange={(e) => setReason(e.target.value)} error={rErr} /><div className="flex gap-2"><Button variant="primary" onClick={confirmReason}>{target === "reject" ? "Reject order" : "Cancel order"}</Button><Button onClick={() => { setTarget(null); setRErr(""); }}>Keep order</Button></div></div>}
          <div><h3 className="mb-2 text-[13px] font-semibold">History</h3>{sel.history.map((h, i) => <div key={i} className="flex flex-wrap items-center gap-2 py-1 text-ink-2"><span className="w-12 tabular-nums">{clock(h.at)}</span><StatusBadge status={h.status} />{h.reason && <span>— {h.reason}</span>}</div>)}</div>
        </>}
      </Dialog>
    </>
  );
}
