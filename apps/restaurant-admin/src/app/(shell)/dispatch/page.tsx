"use client";
import { EmptyState, Button, PageHeader, Skeleton, StatusBadge } from "@repo/ui";
import type { LiveOrder } from "@repo/types";
import { api, clock, useLive } from "@repo/live";
import { toast } from "@/lib/toast";
import { useBranch } from "@/components/shell/branch-context";

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) { return <section><h2 className="mb-3 text-section font-semibold">{title} <span className="text-base font-normal text-ink-2">{count}</span></h2><div className="space-y-3">{children}</div></section>; }
function Card({ o, children }: { o: LiveOrder; children?: React.ReactNode }) {
  return <div className="rounded-card border border-line bg-surface p-4"><div className="flex items-start justify-between gap-2"><div><p className="text-[22px] font-semibold leading-tight">{o.number}</p><p className="text-ink-2">{o.where} · {o.customer}</p></div><StatusBadge status={o.status} /></div>
    <p className="mt-2 text-xs text-ink-2">{o.readyAt ? `Ready since ${clock(o.readyAt)}` : `Placed ${clock(o.createdAt)}`}{o.waiter ? ` · Waiter: ${o.waiter}` : ""}</p>{children && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}</div>;
}
export default function DispatchPage() {
  const { branchId } = useBranch(), { orders, waiters, loading } = useLive(branchId === "all" ? "" : branchId);
  const call = async (id: string, a: string, body: unknown) => { const r = await api(`/api/orders/${id}/${a}`, body); if (!r.ok) toast(r.message, "bad"); };
  if (loading) return <Skeleton className="h-64" />;
  const ready = orders.filter((o) => o.status === "READY"), out = orders.filter((o) => o.status === "OUT_FOR_DELIVERY"), done = orders.filter((o) => o.status === "COMPLETED").slice(0, 4);
  return (
    <>
      <PageHeader title="Dispatch" description="Hand ready orders to waiters or confirm pickup. Counter staff use the Counter display for this." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Ready for pickup" count={ready.length}>{ready.length === 0 && <EmptyState title="Nothing ready" text="Orders appear here when the kitchen marks them ready." />}
          {ready.map((o) => <Card key={o.id} o={o}>{o.type === "DINE_IN" ? (waiters.length ? waiters.map((w) => <Button key={w.id} onClick={() => call(o.id, "assign", { waiter: w.name })}>Assign {w.name}</Button>) : <span className="text-xs text-bad">No waiter on shift</span>) : <Button variant="primary" onClick={() => call(o.id, "complete", {})}>Mark collected</Button>}</Card>)}</Section>
        <Section title="Out for delivery" count={out.length}>{out.length === 0 && <EmptyState title="No deliveries in progress" text="Assigned orders show here until delivered." />}{out.map((o) => <Card key={o.id} o={o}><Button variant="primary" onClick={() => call(o.id, "complete", {})}>Mark delivered</Button></Card>)}</Section>
        <Section title="Recently completed" count={done.length}>{done.map((o) => <Card key={o.id} o={o} />)}</Section>
      </div>
    </>
  );
}
