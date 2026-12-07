"use client";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button, Card, DataTable, EmptyState, KpiStrip, PageHeader, SelectField, Skeleton, type Column } from "@repo/ui";
import { api } from "@repo/live";
import { money } from "@/lib/format";
import { download, toCsv } from "@/lib/download";
import { toast } from "@/lib/toast";
import { useBranch } from "@/components/shell/branch-context";

interface Row { date: string; orders: number; gross: number; discounts: number; refunds: number; tax: number; net: number; collected: number }
interface Rep { days: number; rows: Row[]; totals: Omit<Row, "date">; topDishes: { name: string; qty: number; revenue: number }[]; categoryShare: { name: string; pct: number }[]; paymentMix: { method: string; amount: number }[] }
function Bars({ rows, fmt }: { rows: [string, number][]; fmt: (n: number) => string }) {
  const mx = Math.max(1, ...rows.map((r) => r[1]));
  return <div className="space-y-3">{rows.map(([k, v]) => <div key={k}><div className="flex justify-between gap-2"><span className="truncate">{k}</span><span className="tabular-nums text-ink-2">{fmt(v)}</span></div><div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${(v / mx) * 100}%` }} /></div></div>)}</div>;
}
export default function ReportsPage() {
  const { branchId, label } = useBranch(), [days, setDays] = useState("7"), [rep, setRep] = useState<Rep | null>(null), [err, setErr] = useState("");
  useEffect(() => { setRep(null); void (async () => { const r = await api<Rep>(`/api/admin/reports?branch=${branchId}&days=${days}`); if (r.ok) setRep(r.data); else setErr(r.message); })(); }, [branchId, days]);
  const cols: Column<Row>[] = [{ key: "d", header: "Date", cell: (d) => <b>{d.date}</b> }, { key: "o", header: "Orders", align: "right", sort: (d) => d.orders, cell: (d) => d.orders }, { key: "g", header: "Gross sales", align: "right", sort: (d) => d.gross, cell: (d) => money(d.gross) }, { key: "di", header: "Discounts", align: "right", cell: (d) => money(d.discounts) }, { key: "r", header: "Refunds", align: "right", cell: (d) => money(d.refunds) }, { key: "n", header: "Net sales", align: "right", sort: (d) => d.net, cell: (d) => money(d.net) }, { key: "t", header: "Tax", align: "right", cell: (d) => money(d.tax) }, { key: "c", header: "Collected", align: "right", cell: (d) => money(d.collected) }];
  const exportCsv = () => { if (!rep) return; download(`report-${days}-days.csv`, toCsv([["Date", "Orders", "Gross sales", "Discounts", "Refunds", "Net sales", "Tax", "Collected"], ...rep.rows.map((d) => [d.date, d.orders, d.gross, d.discounts, d.refunds, d.net, d.tax, d.collected])]), "text/csv"); toast("Report exported"); };
  return (
    <>
      <PageHeader title="Reports" description={`${label}. Net sales = gross − discounts − refunds. Collected = money actually received (cash, UPI, card and online), minus refunds.`} actions={<><div className="w-40"><SelectField label="" aria-label="Date range" value={days} onChange={(e) => setDays(e.target.value)} options={[{ value: "7", label: "Last 7 days" }, { value: "14", label: "Last 14 days" }, { value: "30", label: "Last 30 days" }]} /></div><Button disabled={!rep} onClick={exportCsv}><Download size={16} aria-hidden />Export CSV</Button></>} />
      {err ? <p role="alert" className="text-bad">{err}</p> : !rep ? <Skeleton className="h-64" /> : rep.totals.orders === 0 && rep.totals.collected === 0 ? <EmptyState title="No sales in this period" text="Reports are built from your real orders and payments. They appear here as soon as you take orders." /> : <>
        <div className="mb-6"><KpiStrip items={[{ label: "Gross sales", value: money(rep.totals.gross), note: `${rep.totals.orders} orders` }, { label: "Discounts", value: money(rep.totals.discounts), note: "Coupons and offers" }, { label: "Refunds", value: money(rep.totals.refunds), note: "Returned to customers" }, { label: "Net sales", value: money(rep.totals.net), note: "After discounts and refunds" }, { label: "Collected", value: money(rep.totals.collected), note: `Tax in sales: ${money(rep.totals.tax)}` }]} /></div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"><div className="min-w-0"><DataTable rows={[...rep.rows].reverse()} columns={cols} rowKey={(d) => d.date} pageSize={10} /></div>
          <div className="space-y-6"><Card title="Top dishes" aside={<small className="text-xs text-ink-2">Quantity sold</small>}>{rep.topDishes.length ? <Bars rows={rep.topDishes.map((d) => [d.name, d.qty])} fmt={String} /> : <p className="text-ink-2">No sales yet.</p>}</Card>
            <Card title="Category share" aside={<small className="text-xs text-ink-2">% of sales</small>}>{rep.categoryShare.length ? <Bars rows={rep.categoryShare.map((c) => [c.name, c.pct])} fmt={(v) => `${v}%`} /> : <p className="text-ink-2">No sales yet.</p>}</Card>
            <Card title="How guests paid" aside={<small className="text-xs text-ink-2">Amount received</small>}>{rep.paymentMix.length ? <Bars rows={rep.paymentMix.map((m) => [m.method === "ONLINE" ? "Online" : m.method[0] + m.method.slice(1).toLowerCase(), m.amount])} fmt={money} /> : <p className="text-ink-2">No payments recorded yet.</p>}</Card></div></div></>}
    </>
  );
}
