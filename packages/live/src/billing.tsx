"use client";
import { useEffect, useRef, useState } from "react";
import { Printer, RefreshCw } from "lucide-react";
import type { Bill } from "@repo/types";
import { Button, Dialog, SelectField, Skeleton, TextField } from "@repo/ui";
import { api } from "./index";

const money = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function printBill(b: Bill, restaurant: string, branch = "") {
  const w = window.open("", "_blank", "width=420,height=720"); if (!w) return false;
  const rows = b.orders.map((o) => `<div class="o">${esc(o.number)}</div>` + o.items.map((i) => `<div class="r"><span>${i.qty} × ${esc(i.name)}${i.mods.length ? `<br><small>${esc(i.mods.join(", "))}</small>` : ""}</span><span>${money(i.amount)}</span></div>`).join("")).join("");
  const line = (k: string, v: string, bold = false) => `<div class="r${bold ? " b" : ""}"><span>${k}</span><span>${v}</span></div>`;
  w.document.write(`<html><head><title>${esc(b.number)}</title><style>body{font-family:ui-monospace,Menlo,monospace;font-size:12px;padding:18px;max-width:340px;margin:auto}h1{font-size:16px;text-align:center;margin:0}p{text-align:center;margin:2px 0;color:#555}.r{display:flex;justify-content:space-between;gap:8px;padding:2px 0}.b{font-weight:700;font-size:14px;border-top:1px dashed #000;margin-top:6px;padding-top:6px}.o{margin-top:8px;font-weight:700}hr{border:0;border-top:1px dashed #000;margin:8px 0}small{color:#555}</style></head><body>
<h1>${esc(restaurant)}</h1><p>${esc(branch)}</p><p>${esc(b.number)} · ${new Date(b.createdAt).toLocaleString("en-IN")}</p><p>${b.table ? `Table ${String(b.table).padStart(2, "0")}` : "Takeaway"}</p><hr>${rows}<hr>
${line("Subtotal", money(b.subtotal))}${b.discount ? line("Discount", "−" + money(b.discount)) : ""}${b.taxByRate.map((g) => line(`GST ${g.rate}%`, money(g.amount))).join("")}${b.serviceCharge ? line(`Service charge ${b.serviceChargePct}%`, money(b.serviceCharge)) : ""}${b.roundOff ? line("Round off", money(b.roundOff)) : ""}${line("TOTAL", money(b.total), true)}
${b.payments.map((p) => line(`Paid · ${p.method}${p.reference ? " " + esc(p.reference) : ""}`, money(p.amount))).join("")}${b.status === "PAID" ? "<hr><p>PAID. Thank you!</p>" : line("Due", money(b.total - b.paid), true)}</body></html>`);
  w.document.close(); w.focus(); w.print(); return true;
}
export interface BillTarget { billId?: string; sessionId?: string; orderId?: string; title: string; branch?: string }
/** Generate (or refresh) the bill for a table session or a takeaway order, take payment (split allowed) and print. All maths is on the server. */
export function BillDialog({ target, restaurant, onClose, canForce }: { target: BillTarget | null; restaurant: string; onClose: () => void; canForce?: boolean }) {
  const [bill, setBill] = useState<Bill | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [method, setMethod] = useState("CASH"), [amount, setAmount] = useState(""), [ref, setRef] = useState(""), [force, setForce] = useState(false), key = useRef("");
  const gen = async () => { if (!target) return; setBusy(true); const r = target.billId ? await api<Bill>(`/api/bills/${target.billId}`) : await api<Bill>("/api/bills/generate", { sessionId: target.sessionId, orderId: target.orderId }); setBusy(false); if (r.ok) { setBill(r.data); setErr(""); setAmount(String(Math.max(0, r.data.total - r.data.paid))); } else { setBill(null); setErr(r.message); } };
  useEffect(() => { setBill(null); setErr(""); setRef(""); setForce(false); key.current = ""; if (target) void gen(); }, [target?.billId, target?.sessionId, target?.orderId]); // eslint-disable-line react-hooks/exhaustive-deps
  const due = bill ? Math.round((bill.total - bill.paid) * 100) / 100 : 0;
  const pay = async () => {
    if (!bill) return; key.current ||= crypto.randomUUID(); setBusy(true);
    const r = await api<Bill>(`/api/bills/${bill.id}/pay`, { method, amount: Number(amount), reference: ref, force }, { "Idempotency-Key": key.current }); setBusy(false);
    if (r.ok) { key.current = ""; setBill(r.data); setErr(""); setAmount(String(Math.max(0, r.data.total - r.data.paid))); setRef(""); } else setErr(r.message);
  };
  return (
    <Dialog side open={!!target} onClose={onClose} title={target ? `Bill · ${target.title}` : ""}
      footer={bill && <><Button onClick={() => void gen()} disabled={busy}><RefreshCw size={14} aria-hidden />Refresh</Button><Button onClick={() => { if (!printBill(bill, restaurant, target?.branch)) setErr("Allow pop-ups to print."); }}><Printer size={14} aria-hidden />Print</Button></>}>
      {!bill && !err && <Skeleton className="h-64" />}
      {err && <p role="alert" className="rounded-field bg-bad-bg p-3 text-bad">{err}</p>}
      {bill && <>
        <div className="flex items-center justify-between"><div><p className="font-semibold">{bill.number}</p><p className="text-xs text-ink-2">{bill.table ? `Table ${String(bill.table).padStart(2, "0")}` : "Takeaway"} · by {bill.createdBy}</p></div><span className={bill.status === "PAID" ? "rounded-full bg-ok-bg px-2.5 py-0.5 text-xs font-bold text-ok" : "rounded-full bg-warn-bg px-2.5 py-0.5 text-xs font-bold text-warn"}>{bill.status === "PAID" ? "Paid" : "Open"}</span></div>
        {bill.pending.length > 0 && bill.status === "OPEN" && <p role="status" className="rounded-field bg-warn-bg p-3 text-warn">Not served yet: {bill.pending.map((p) => p.number).join(", ")}. Complete or cancel {bill.pending.length > 1 ? "them" : "it"} before taking payment.</p>}
        <div>{bill.orders.map((o) => <div key={o.number} className="border-t border-line py-2 first:border-0"><p className="text-xs font-bold text-ink-2">{o.number}</p>{o.items.map((i, k) => <div key={k} className="flex justify-between gap-2"><span>{i.qty} × {i.name}{i.mods.length > 0 && <span className="block text-xs text-ink-2">{i.mods.join(" · ")}</span>}</span><span className="tabular-nums">{money(i.amount)}</span></div>)}</div>)}</div>
        <div className="space-y-1 border-t border-line pt-3">
          {[["Subtotal", money(bill.subtotal)], ...(bill.discount ? [["Discount", "−" + money(bill.discount)]] : []), ...bill.taxByRate.map((g) => [`GST ${g.rate}%`, money(g.amount)]), ...(bill.serviceCharge ? [[`Service charge ${bill.serviceChargePct}%`, money(bill.serviceCharge)]] : []), ...(bill.roundOff ? [["Round off", money(bill.roundOff)]] : [])].map(([k, v]) => <div key={k} className="flex justify-between text-ink-2"><span>{k}</span><span className="tabular-nums">{v}</span></div>)}
          <div className="flex justify-between border-t border-line pt-2 text-lg font-bold"><span>Total</span><span className="tabular-nums">{money(bill.total)}</span></div></div>
        {bill.payments.length > 0 && <div className="rounded-card bg-surface-2 p-3">{bill.payments.map((p) => <div key={p.id} className="flex justify-between"><span>{p.method}{p.reference && ` · ${p.reference}`} <span className="text-xs text-ink-2">{p.by}</span></span><span className="tabular-nums">{money(p.amount)}</span></div>)}<div className="mt-1 flex justify-between border-t border-line pt-1 font-semibold"><span>{bill.status === "PAID" ? "Paid in full" : "Still due"}</span><span className="tabular-nums">{bill.status === "PAID" ? money(bill.paid) : money(due)}</span></div></div>}
        {bill.status === "OPEN" && <div className="space-y-3 rounded-card border border-line p-3"><p className="font-semibold">Take payment</p>
          <div className="grid grid-cols-2 gap-3"><SelectField label="Method" value={method} onChange={(e) => setMethod(e.target.value)} options={[{ value: "CASH", label: "Cash" }, { value: "UPI", label: "UPI" }, { value: "CARD", label: "Card" }]} /><TextField label="Amount (₹)" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} hint={`Due ${money(due)}. Pay part now and the rest later to split.`} /></div>
          {method !== "CASH" && <TextField label="Reference" optional value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Transaction / last 4 digits" />}
          {canForce && bill.pending.length > 0 && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />Take payment even though some orders aren’t served (manager override)</label>}
          <Button variant="primary" className="h-11 w-full justify-center" disabled={busy || !(Number(amount) > 0)} onClick={pay}>{busy ? "Recording…" : `Record ${money(Number(amount) || 0)}`}</Button></div>}
      </>}
    </Dialog>
  );
}
