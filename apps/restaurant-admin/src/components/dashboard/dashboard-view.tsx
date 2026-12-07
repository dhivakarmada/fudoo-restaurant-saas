"use client";
import { useState } from "react";
import Link from "next/link";
import { Info, Plus, Receipt, RotateCcw, TriangleAlert } from "lucide-react";
import type { DateRange } from "@repo/types";
import { Button, Card, EmptyState, ErrorState, KpiStrip, Skeleton, StatusBadge } from "@repo/ui";
import { useDashboard } from "@/hooks/use-dashboard";
import { greeting, money } from "@/lib/format";
import { useStore } from "@/lib/store";
import { useAdmin } from "@/components/shell/admin-context";
import { useBranch } from "@/components/shell/branch-context";
import { HoursChart, SalesChart } from "./charts";
import { ManagerDashboard } from "./manager-dashboard";

const RANGES: { id: DateRange; label: string; vs: string }[] = [
  { id: "today", label: "Today", vs: "vs yesterday" }, { id: "yesterday", label: "Yesterday", vs: "vs previous day" },
  { id: "last7", label: "Last 7 days", vs: "vs prior 7 days" }, { id: "last30", label: "Last 30 days", vs: "vs prior 30 days" },
];
function Header({ range, setRange, scope, demo }: { range: DateRange; setRange: (r: DateRange) => void; scope: string; demo: boolean }) {
  const { user } = useAdmin(), date = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0"><h1 className="text-[24px] font-semibold leading-tight sm:text-page">{greeting()}, {user.name.split(" ")[0]}</h1><p className="mt-1 text-ink-2">{scope} · {date}</p></div>
        <div className="flex flex-wrap gap-2">
          <label htmlFor="range" className="sr-only">Date range</label>
          <select id="range" value={range} onChange={(e) => setRange(e.target.value as DateRange)} className="h-9 rounded-field border border-line bg-surface px-2.5 text-[13px] font-medium">{RANGES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
          <Link href="/orders"><Button variant="primary"><Receipt size={16} aria-hidden />View orders</Button></Link>
        </div>
      </div>
      {demo && <p className="mb-6 flex items-start gap-2 rounded-field bg-surface-2 px-3 py-2 text-xs text-ink-2"><Info size={16} className="mt-px flex-none" aria-hidden />Demo workspace: earlier history is sample data. Today’s orders placed in the apps are live.</p>}
    </>
  );
}
function SetupChecklist() {
  const st = useStore(), steps = [
    { done: !!st.branches?.some((b) => b.address.trim().length > 5), label: "Add your branch address and phone", href: "/branches" },
    { done: (st.categories?.length ?? 0) > 0 && (st.products?.length ?? 0) > 0, label: "Add categories and dishes (with photos)", href: "/menu" },
    { done: !!st.tables?.some((t) => t.qrToken && t.qrActive), label: "Add tables and download their QR codes", href: "/tables" },
    { done: (st.staff?.length ?? 0) > 1, label: "Invite your team (chefs, counter, waiters)", href: "/staff" },
    { done: !!st.profile?.brand.cover || st.profile?.store.theme !== "cream", label: "Make the ordering page yours", href: "/storefront" },
  ], left = steps.filter((x) => !x.done).length;
  if (!left) return null;
  return <section aria-label="Setup checklist" className="mb-6 rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">Get ready for your first order · {steps.length - left} of {steps.length} done</h2><ul className="mt-3 space-y-2">{steps.map((x) => <li key={x.label} className="flex items-center gap-3"><span className={x.done ? "grid h-5 w-5 place-items-center rounded-full bg-ok text-[11px] text-white" : "h-5 w-5 rounded-full border-2 border-line"}>{x.done ? "✓" : ""}</span>{x.done ? <span className="text-ink-2 line-through">{x.label}</span> : <Link href={x.href} className="font-medium text-accent hover:underline">{x.label}</Link>}</li>)}</ul></section>;
}
function OwnerDashboard() {
  const { branchId, label } = useBranch(), tenant = useStore((s) => s.tenant), [range, setRange] = useState<DateRange>("today");
  const q = useDashboard(branchId, range), scope = branchId === "all" ? "All branches combined" : label;
  const header = <Header range={range} setRange={setRange} scope={scope} demo={tenant?.slug === "spice-route"} />;
  if (q.isPending) return (<>{header}<Skeleton className="mb-6 h-28" /><div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]"><div className="space-y-6"><Skeleton className="h-72" /><Skeleton className="h-64" /></div><div className="space-y-6"><Skeleton className="h-60" /><Skeleton className="h-72" /></div></div></>);
  if (q.isError) return (<>{header}<ErrorState title="Couldn’t load the dashboard" text={q.error instanceof Error ? q.error.message : "Check your connection and try again."}><Button variant="primary" onClick={() => q.refetch()}><RotateCcw size={16} aria-hidden />Try again</Button></ErrorState></>);
  const d = q.data;
  if (d.empty) return (<>{header}<SetupChecklist /><EmptyState title={`No orders yet${branchId === "all" ? "" : ` at ${label}`}`} text="Orders from your table QR codes and takeaway link appear here the moment they’re placed."><span /></EmptyState></>);
  const vs = RANGES.find((r) => r.id === range)!.vs;
  const delta = (p?: number) => p === undefined ? "Today so far" : <><span className={p >= 0 ? "font-semibold text-ok" : "font-semibold text-bad"}>{p >= 0 ? "▲" : "▼"} {Math.abs(p)}%</span> {vs}</>;
  const k = d.kpis;
  return (
    <>
      {header}
      <div className="mb-6"><KpiStrip items={[
        { label: range === "today" ? "Today’s revenue" : "Revenue", value: money(k.revenue.value), note: delta(k.revenue.deltaPct) }, { label: "Total orders", value: String(k.orders.value), note: delta(k.orders.deltaPct) },
        { label: "Average order value", value: money(k.avgOrderValue.value), note: delta(k.avgOrderValue.deltaPct) }, { label: "Active tables", value: `${k.activeTables.active} / ${k.activeTables.total}`, note: "Live" }, { label: "Pending orders", value: String(k.pendingOrders), note: "Waiting to be accepted" }]} /></div>
      {branchId === "all" && d.byBranch.length > 1 && (
        <div className="mb-6"><Card title="By branch" aside={<small className="text-xs text-ink-2">Same date range</small>}>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] border-collapse"><thead><tr className="text-left text-xs font-medium text-ink-2"><th className="pb-2 font-medium">Branch</th><th className="pb-2 text-right font-medium">Revenue</th><th className="pb-2 text-right font-medium">Orders</th><th className="pb-2 text-right font-medium">Avg order</th><th className="pb-2 text-right font-medium">Tables in use</th><th className="pb-2 text-right font-medium">Pending</th></tr></thead>
            <tbody>{d.byBranch.map((b) => <tr key={b.id} className="border-t border-line"><td className="py-3 font-semibold">{b.name}</td><td className="text-right">{money(b.revenue)}</td><td className="text-right">{b.orders}</td><td className="text-right">{money(b.avgOrderValue)}</td><td className="text-right">{b.activeTables} / {b.totalTables}</td><td className="text-right">{b.pending}</td></tr>)}</tbody></table></div></Card></div>)}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Card title="Sales overview" aside={<small className="text-xs text-ink-2">By {d.sales.granularity} · gross sales</small>}><SalesChart sales={d.sales} /></Card>
          <Card title="Recent transactions" aside={<Link href="/orders" className="text-[13px] font-semibold text-accent hover:underline">View all</Link>}>
            {d.transactions.length === 0 ? <p className="text-ink-2">No orders yet today.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[520px] border-collapse"><thead><tr className="text-left text-xs font-medium text-ink-2">{["Order", "Type", "Items", "Method", "Status"].map((h) => <th key={h} className="pb-2 pr-2 font-medium">{h}</th>)}<th className="pb-2 text-right font-medium">Amount</th></tr></thead>
              <tbody>{d.transactions.map((t) => <tr key={t.orderNumber} className="border-t border-line"><td className="py-3 pr-2 font-semibold">{t.orderNumber}</td><td className="pr-2">{t.context}</td><td className="pr-2">{t.items}</td><td className="pr-2">{t.method}</td><td className="pr-2"><StatusBadge status={t.payment} /></td><td className="text-right">{money(t.amount)}</td></tr>)}</tbody></table></div>}</Card>
          <Card title="Peak ordering hours" aside={<small className="text-xs text-ink-2">Orders per hour</small>}><HoursChart hours={d.peakHours} /></Card>
        </div>
        <div className="min-w-0 space-y-6">
          <Card title="Live orders" aside={<Link href="/orders" className="text-[13px] font-semibold text-accent hover:underline">Open orders</Link>}>
            {d.liveOrders.length === 0 ? <p className="text-ink-2">Nothing in progress.</p> : d.liveOrders.map((o) => <div key={o.orderNumber} className="flex items-center gap-3 border-t border-line py-3 first:border-0 first:pt-0"><div className="flex-1"><p className="font-semibold">{o.orderNumber} · {o.context}</p><p className="text-xs text-ink-2">{o.minutesAgo} min ago</p></div><StatusBadge status={o.status} /></div>)}</Card>
          <Card title="Popular items" aside={<small className="text-xs text-ink-2">{RANGES.find((r) => r.id === range)!.label}</small>}>
            {d.popularItems.length === 0 ? <p className="text-ink-2">No sales yet.</p> : d.popularItems.map((p) => <div key={p.name} className="flex items-center gap-3 border-t border-line py-3 first:border-0 first:pt-0"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${(p.quantity / d.popularItems[0]!.quantity) * 100}%` }} /></div></div><span className="tabular-nums">{p.quantity}</span></div>)}</Card>
          <Card title="Needs attention">
            {d.alerts.length === 0 ? <p className="text-ink-2">All clear.</p> : d.alerts.map((a) => <div key={a.message} className="flex gap-2.5 border-t border-line py-2.5 first:border-0 first:pt-0">{a.severity === "info" ? <Info size={18} className="mt-0.5 flex-none text-info" aria-hidden /> : <TriangleAlert size={18} className={a.severity === "danger" ? "mt-0.5 flex-none text-bad" : "mt-0.5 flex-none text-warn"} aria-hidden />}<div><p className="font-semibold">{a.message}</p><p className="text-xs text-ink-2">{a.source}</p></div></div>)}</Card>
        </div>
      </div>
    </>
  );
}

/** Owners get the company-wide (or per-branch) dashboard; branch managers get their own operational branch dashboard. */
export function DashboardView() { const { user } = useAdmin(); return user.role === "BRANCH_MANAGER" ? <ManagerDashboard /> : <OwnerDashboard />; }
