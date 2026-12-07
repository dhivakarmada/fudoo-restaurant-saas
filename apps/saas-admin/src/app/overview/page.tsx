"use client";
import Link from "next/link";
import { Card, KpiStrip } from "@repo/ui";
import { useStore } from "@/lib/store";
import { money } from "@/lib/format";

export default function Overview() {
  const { restaurants, tickets, plans, payments } = useStore();
  const active = restaurants.filter((r) => r.status === "ACTIVE"), trials = restaurants.filter((r) => r.status === "TRIAL"), mrr = active.reduce((s, r) => s + r.mrr, 0), open = tickets.filter((t) => t.status !== "RESOLVED").length;
  const months = new Map<string, number>(); [...restaurants].sort((a, b) => a.joined.localeCompare(b.joined)).forEach((r) => months.set(r.joined.slice(0, 7), (months.get(r.joined.slice(0, 7)) ?? 0) + 1));
  let acc = 0; const growth = [...months.entries()].slice(-6).map(([m, n]) => { acc += n; return [new Date(m + "-01").toLocaleDateString("en-GB", { month: "short" }), acc] as const; });
  const mx = Math.max(1, ...growth.map((g) => g[1])), collected = payments.filter((p) => p.status === "PAID").reduce((s, p) => s + p.amount, 0);
  return (
    <>
      <div className="mb-6"><h1 className="text-page font-semibold">Platform overview</h1><p className="mt-1 text-ink-2">Restaurants, subscriptions and revenue across the platform.</p></div>
      <div className="mb-6"><KpiStrip items={[
        { label: "Restaurants", value: String(restaurants.length), note: `${restaurants.filter((r) => ["SUSPENDED", "INACTIVE", "EXPIRED"].includes(r.status)).length} not active` }, { label: "Active subscriptions", value: String(active.length), note: `${plans.length} plans` }, { label: "Monthly recurring revenue", value: money(mrr), note: "Active subscriptions" },
        { label: "Trials in progress", value: String(trials.length), note: <Link href="/subscriptions" className="font-semibold text-accent hover:underline">See trials</Link> }, { label: "Open tickets", value: String(open), note: <Link href="/support" className="font-semibold text-accent hover:underline">Open support</Link> }]} /></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Restaurants over time" aside={<small className="text-xs text-ink-2">Cumulative</small>}>
          <svg viewBox="0 0 360 150" className="block h-auto w-full" role="img" aria-label="Restaurants by month">{growth.map(([m, v], i) => { const h = (110 * v) / mx; return <g key={m + i}><rect x={i * 58 + 10} y={125 - h} width={38} height={h} rx={4} fill={i === growth.length - 1 ? "var(--accent)" : "var(--accent-soft)"}><title>{`${m}: ${v}`}</title></rect><text x={i * 58 + 29} y={142} textAnchor="middle" className="fill-muted text-xs">{m}</text></g>; })}</svg></Card>
        <Card title="Plan distribution">{plans.map((p) => { const n = restaurants.filter((r) => r.planId === p.id).length; return <div key={p.id} className="mb-3 last:mb-0"><div className="flex justify-between"><span>{p.name}</span><span className="tabular-nums text-ink-2">{n}</span></div><div className="mt-1 h-1.5 rounded-full bg-surface-2"><div className="h-full rounded-full bg-accent" style={{ width: `${restaurants.length ? (n / restaurants.length) * 100 : 0}%` }} /></div></div>; })}</Card>
        <Card title="Recent signups" aside={<Link href="/restaurants" className="text-[13px] font-semibold text-accent hover:underline">View all</Link>}>{[...restaurants].sort((a, b) => b.joined.localeCompare(a.joined)).slice(0, 4).map((r) => <div key={r.id} className="flex justify-between border-t border-line py-2.5 first:border-0 first:pt-0"><div><p className="font-semibold">{r.name}</p><p className="text-xs text-ink-2">{r.city} · {r.owner}</p></div><span className="text-xs text-ink-2">{r.joined}</span></div>)}</Card>
        <Card title="Subscription revenue" aside={<small className="text-xs text-ink-2">All time</small>}><p className="text-kpi font-semibold">{money(collected)}</p><p className="text-ink-2">Collected from {payments.filter((p) => p.status === "PAID").length} paid subscription payments. Restaurant food sales are tracked separately.</p></Card>
      </div>
    </>
  );
}
