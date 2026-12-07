"use client";
import { useEffect, useState } from "react";
import { Receipt } from "lucide-react";
import type { Bill } from "@repo/types";
import { Badge, Button, DataTable, EmptyState, PageHeader, Skeleton, type Column } from "@repo/ui";
import { BillDialog, api, clock, useLive, type BillTarget } from "@repo/live";
import { money } from "@/lib/format";
import { useStore } from "@/lib/store";
import { useAdmin } from "@/components/shell/admin-context";
import { useBranch } from "@/components/shell/branch-context";

export default function BillingPage() {
  const { branchId, branches } = useBranch(), { sessions, orders, loading } = useLive(branchId === "all" ? "" : branchId), profile = useStore((s) => s.profile), { user } = useAdmin();
  const [bills, setBills] = useState<Bill[] | null>(null), [target, setTarget] = useState<BillTarget | null>(null), bn = (id: string) => branches.find((b) => b.id === id)?.name ?? "";
  useEffect(() => { void (async () => { const r = await api<Bill[]>("/api/bills/list"); if (r.ok) setBills(r.data); })(); }, [target]);
  const takeaway = orders.filter((o) => o.type === "TAKEAWAY" && o.payment === "UNPAID" && !["CANCELLED", "REJECTED"].includes(o.status));
  const cols: Column<Bill>[] = [{ key: "n", header: "Bill", cell: (b) => <b>{b.number}</b>, sort: (b) => b.number }, { key: "t", header: "For", cell: (b) => (b.table ? `Table ${String(b.table).padStart(2, "0")}` : "Takeaway") }, ...(branches.length > 1 ? [{ key: "b", header: "Branch", cell: (b: Bill) => bn(b.branchId) }] : []),
    { key: "d", header: "Created", cell: (b) => `${new Date(b.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })} ${clock(b.createdAt)}`, sort: (b) => b.createdAt }, { key: "a", header: "Total", align: "right", cell: (b) => money(b.total), sort: (b) => b.total },
    { key: "s", header: "Status", cell: (b) => <Badge tone={b.status === "PAID" ? "ok" : "warn"}>{b.status === "PAID" ? "Paid" : b.paid ? `Part-paid ${money(b.paid)}` : "Open"}</Badge> }, { key: "x", header: "", align: "right", cell: (b) => <Button onClick={() => setTarget({ billId: b.id, title: b.number })}>View</Button> }];
  return (
    <>
      <PageHeader title="Billing" description="Generate a bill for a table or takeaway order, take payment (split between cash, UPI and card), and print it. Every amount is calculated by the server from the orders." />
      <h2 className="mb-3 text-section font-semibold">Open tables</h2>
      {loading ? <Skeleton className="h-32" /> : sessions.length === 0 && takeaway.length === 0 ? <div className="mb-8"><EmptyState title="Nothing to bill" text="Tables with orders and unpaid takeaway orders appear here." /></div> : (
        <div className="mb-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {sessions.map((s) => <div key={s.id} className="rounded-card border border-line bg-surface p-4"><p className="text-[22px] font-semibold">Table {String(s.table).padStart(2, "0")}</p><p className="text-xs text-ink-2">{branches.length > 1 ? `${bn(s.branchId)} · ` : ""}{s.orders} order{s.orders > 1 ? "s" : ""} · since {clock(s.openedAt)}{s.pending > 0 && ` · ${s.pending} not served`}</p><p className="mt-2 text-xl font-bold">{money(s.total)}</p><Button variant="primary" className="mt-3 w-full justify-center gap-1.5" onClick={() => setTarget({ sessionId: s.id, title: `Table ${String(s.table).padStart(2, "0")}`, branch: bn(s.branchId) })}><Receipt size={16} aria-hidden />{s.billNumber ? `Open ${s.billNumber}` : "Generate bill"}</Button></div>)}
          {takeaway.map((o) => <div key={o.id} className="rounded-card border border-line bg-surface p-4"><p className="text-[22px] font-semibold">{o.number}</p><p className="text-xs text-ink-2">{o.where} · {o.customer}</p><p className="mt-2 text-xl font-bold">{money(o.total)}</p><Button className="mt-3 w-full justify-center gap-1.5" onClick={() => setTarget({ orderId: o.id, title: `${o.number} · ${o.where}`, branch: bn(o.branchId) })}><Receipt size={16} aria-hidden />Generate bill</Button></div>)}</div>)}
      <h2 className="mb-3 text-section font-semibold">Recent bills</h2>
      {bills === null ? <Skeleton className="h-40" /> : bills.length === 0 ? <EmptyState title="No bills yet" text="Bills you generate show here." /> : <DataTable rows={bills} columns={cols} rowKey={(b) => b.id} pageSize={10} />}
      <BillDialog target={target} restaurant={profile?.name ?? ""} onClose={() => setTarget(null)} canForce={user.role !== "WAITER"} />
    </>
  );
}
