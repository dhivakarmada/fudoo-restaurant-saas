"use client";
import { useEffect, useState } from "react";
import { Lock, RotateCcw } from "lucide-react";
import { Badge, Button, DataTable, Dialog, EmptyState, PageHeader, Skeleton, StatusBadge, TextField, type Column } from "@repo/ui";
import { GatewayForm, api, type GatewayCfg } from "@repo/live";
import { money } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useAdmin } from "@/components/shell/admin-context";

type Cfg = GatewayCfg & { planAllows: boolean };
interface Pay { id: string; orderNumber: string; where: string; provider: string; mode: string; amount: number; status: string; paidAt: number | null; refunded: number }
export default function PaymentsPage() {
  const { isOwner } = useAdmin(), [cfg, setCfg] = useState<Cfg | null>(null), [pays, setPays] = useState<Pay[] | null>(null), [rf, setRf] = useState<Pay | null>(null), [amt, setAmt] = useState(""), [why, setWhy] = useState(""), [rfErr, setRfErr] = useState(""), [busy, setBusy] = useState(false);
  const loadPays = async () => { const r = await api<Pay[]>("/api/admin/payments/list"); if (r.ok) setPays(r.data); };
  useEffect(() => { void loadPays(); if (isOwner) void (async () => { const r = await api<Cfg>("/api/admin/payments/config"); if (r.ok) setCfg(r.data); })(); }, [isOwner]);
  const refund = async () => { if (!rf) return; setBusy(true); const r = await api(`/api/payments/${rf.id}/refund`, { amount: Number(amt), reason: why }, { "Idempotency-Key": crypto.randomUUID() }); setBusy(false); if (r.ok) { toast("Refund sent to the gateway"); setRf(null); void loadPays(); } else setRfErr(r.message); };
  const cols: Column<Pay>[] = [
    { key: "o", header: "Order", cell: (p) => <div><b>{p.orderNumber}</b><p className="text-xs text-ink-2">{p.where}</p></div> }, { key: "p", header: "Gateway", cell: (p) => <span className="capitalize">{p.provider} · {p.mode}</span> },
    { key: "a", header: "Amount", align: "right", sort: (p) => p.amount, cell: (p) => money(p.amount) }, { key: "r", header: "Refunded", align: "right", cell: (p) => (p.refunded ? money(p.refunded) : "—") },
    { key: "s", header: "Status", cell: (p) => <StatusBadge status={p.status} /> }, { key: "t", header: "Paid", cell: (p) => (p.paidAt ? new Date(p.paidAt).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) : "—") },
    { key: "x", header: "", align: "right", cell: (p) => (["PAID", "PARTIALLY_REFUNDED"].includes(p.status) ? <Button onClick={() => { setRf(p); setAmt(String(p.amount - p.refunded)); setWhy(""); setRfErr(""); }}><RotateCcw size={14} aria-hidden />Refund</Button> : null) },
  ];
  return (
    <>
      <PageHeader title="Payments" description={isOwner ? "Connect your own payment gateway so guests can pay online. Money goes straight to your bank account; we never hold your funds." : "Online payments received by your restaurant, and refunds."} />
      {isOwner && (cfg === null ? <Skeleton className="mb-8 h-64" /> : !cfg.planAllows ? (
        <div className="mb-8 flex flex-col items-center gap-2 rounded-card border border-line bg-surface px-4 py-12 text-center"><Lock size={28} className="text-muted" aria-hidden /><h2 className="text-[17px] font-semibold">Online payments aren’t in your plan</h2><p className="text-ink-2">Upgrade to Growth or above to connect a gateway.</p></div>
      ) : (
        <div className="mb-8"><GatewayForm cfg={cfg} enableLabel="Accept online payments at checkout" enableHint="Customers see “Pay online” next to “Pay at counter”."
          notice="Only the owner can see or change these settings. Keys are encrypted on our servers, used only to talk to your gateway, and never shown again after you save. Staff and managers have no access. Money goes straight to your own bank account; we never hold it."
          onSave={async (b) => { const r = await api<Cfg>("/api/admin/payments/config", b); if (r.ok) { setCfg({ ...r.data, planAllows: true }); toast("Payment settings saved"); return { cfg: r.data }; } return { error: r.message }; }}
          onTest={async () => { const r = await api<{ ok: boolean; message: string }>("/api/admin/payments/test", {}); return r.ok ? r.data : { ok: false, message: r.message }; }} /></div>))}
      <h2 className="mb-3 text-section font-semibold">Online payments received</h2>
      {pays === null ? <Skeleton className="h-32" /> : pays.length === 0 ? <EmptyState title="No online payments yet" text="Payments made through your gateway appear here, with refunds." /> : <DataTable rows={pays} columns={cols} rowKey={(p) => p.id} pageSize={10} />}
      <Dialog open={!!rf} onClose={() => setRf(null)} title={rf ? `Refund ${rf.orderNumber}` : ""} footer={<><Button onClick={() => setRf(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={refund}>{busy ? "Sending…" : "Send refund"}</Button></>}>
        {rf && <><p className="text-ink-2">Paid {money(rf.amount)}{rf.refunded ? ` · already refunded ${money(rf.refunded)}` : ""}. The refund goes back to the customer’s original payment method.</p><TextField label="Amount (₹)" type="number" value={amt} onChange={(e) => setAmt(e.target.value)} /><TextField label="Reason" value={why} onChange={(e) => setWhy(e.target.value)} error={rfErr} /><Badge tone="info">Refunds can’t be undone</Badge></>}
      </Dialog>
    </>
  );
}
