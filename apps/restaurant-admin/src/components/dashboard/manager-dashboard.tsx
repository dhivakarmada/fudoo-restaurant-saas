"use client";
import Link from "next/link";
import { BookOpen, LayoutGrid, Plus, ReceiptText, Users } from "lucide-react";
import type { LiveOrder } from "@repo/types";
import { Button, Card, KpiStrip, Skeleton, StatusBadge } from "@repo/ui";
import { NotificationTray, SoundControl, api, clock, formatDuration, minutesSince, useLive, useNotifications, useNow, useSound } from "@repo/live";
import { useDashboard } from "@/hooks/use-dashboard";
import { greeting, money } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useStore } from "@/lib/store";
import { useAdmin } from "@/components/shell/admin-context";
import { useBranch } from "@/components/shell/branch-context";

const REQ = { CALL_WAITER: "Waiter called", BILL: "Bill requested", ASSIST: "Needs assistance" } as const;
/** The branch manager's home: what is happening in THIS branch right now, who is on shift, who needs help, and the shortcuts they use most. */
export function ManagerDashboard() {
  const { user } = useAdmin(), { branchId, label } = useBranch(), q = useDashboard(branchId, "today"), { orders, requests, waiters, sessions, notifications, loading } = useLive(branchId), now = useNow(10000), sound = useSound("manager");
  const staff = useStore((s) => s.staff) ?? [], products = useStore((s) => s.products) ?? [], inventory = useStore((s) => s.inventory) ?? [];
  useNotifications(notifications, loading, { sound, quiet: ["ORDER_NEW", "READY"], nag: ["ESCALATION"], nagMs: 45000 });
  const active = orders.filter((o) => !["COMPLETED", "CANCELLED", "REJECTED"].includes(o.status)), by = (s: string[]) => active.filter((o) => s.includes(o.status)).length, openReq = requests.filter((r) => r.status !== "RESOLVED"), onDuty = waiters.filter((w) => w.onDuty);
  const team = staff.filter((s) => s.branchIds.includes(branchId) && s.active), soldOut = products.filter((p) => p.branchId === branchId && !p.available), low = inventory.filter((i) => i.branchId === branchId && i.stock <= i.reorder);
  const k = q.data?.kpis, assign = async (rid: string, uid: string) => { const r = await api(`/api/requests/${rid}/assign`, { userId: uid }); toast(r.ok ? "Reassigned" : r.message, r.ok ? "ok" : "bad"); };
  const tiles = [["New", by(["PENDING_CONFIRMATION"]), "text-warn"], ["Cooking", by(["CONFIRMED", "PREPARING", "PARTIALLY_READY"]), "text-info"], ["Ready", by(["READY"]), "text-ok"], ["With waiters", by(["OUT_FOR_DELIVERY"]), "text-accent"]] as const;
  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-[24px] font-semibold leading-tight sm:text-page">{greeting()}, {user.name.split(" ")[0]}</h1><p className="mt-1 text-ink-2">{label} · branch manager</p></div><SoundControl sound={sound} kind="pickup" /></div>
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-5">{[["/menu", "Add a dish", Plus], ["/menu", "Menu & prices", BookOpen], ["/tables", "Tables & QR", LayoutGrid], ["/staff", "Staff & shifts", Users], ["/billing", "Billing", ReceiptText]].map(([href, text, I]) => { const Icon = I as typeof Plus; return <Link key={text as string} href={href as string} className="flex h-12 items-center gap-2 rounded-field border border-line bg-surface px-3 text-[13px] font-semibold hover:bg-surface-2"><Icon size={16} className="text-accent" aria-hidden />{text as string}</Link>; })}</div>
      <div className="mb-6"><NotificationTray items={notifications.filter((n) => ["ESCALATION", "REQUEST_INFO", "BILL_REQUEST"].includes(n.kind))} /></div>
      <div className="mb-6">{!k ? <Skeleton className="h-28" /> : <KpiStrip items={[{ label: "Today’s revenue", value: money(k.revenue.value), note: label }, { label: "Orders", value: String(k.orders.value), note: "Today" }, { label: "Average order", value: money(k.avgOrderValue.value), note: "Today" }, { label: "Tables in use", value: `${k.activeTables.active} / ${k.activeTables.total}`, note: `${sessions.length} open bills` }, { label: "Waiting to accept", value: String(k.pendingOrders), note: "New orders" }]} />}</div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          <Card title="Live orders" aside={<Link href="/orders" className="text-[13px] font-semibold text-accent hover:underline">All orders</Link>}>
            <div className="mb-4 grid grid-cols-4 gap-2 text-center">{tiles.map(([t, n, c]) => <div key={t} className="rounded-card bg-surface-2 p-3"><p className={`text-3xl font-bold ${c}`}>{n}</p><p className="text-xs text-ink-2">{t}</p></div>)}</div>
            {active.length === 0 ? <p className="text-ink-2">No orders in progress.</p> : active.slice(0, 6).map((o: LiveOrder) => <div key={o.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0"><div className="flex-1"><p className="font-semibold">{o.number} · {o.where}</p><p className="text-xs text-ink-2">{o.items.reduce((s, i) => s + i.qty, 0)} items · {minutesSince(o.createdAt, now)} min ago{o.waiter ? ` · ${o.waiter}` : ""}</p></div><StatusBadge status={o.status} /></div>)}</Card>
          <Card title="Table requests" aside={<span className="text-xs text-ink-2">{openReq.length} open</span>}>
            {openReq.length === 0 ? <p className="text-ink-2">No open requests. Requests are assigned to waiters automatically.</p> : openReq.map((r) => <div key={r.id} className="border-t border-line py-3 first:border-0 first:pt-0"><p className="font-semibold">Table {String(r.table).padStart(2, "0")} · {REQ[r.type]}{r.escalated && <span className="ml-2 text-xs text-bad">waiting too long</span>}</p>
              <p className="text-xs text-ink-2">{r.assignedName ? `${r.assignedName} · ${r.status === "ACKNOWLEDGED" ? "on the way" : "notified"}` : "Nobody assigned"} · {minutesSince(r.createdAt, now)} min</p>
              {onDuty.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{onDuty.filter((w) => w.id !== r.assignedTo).map((w) => <Button key={w.id} className="h-9" onClick={() => assign(r.id, w.id)}>Give to {w.name}</Button>)}</div>}</div>)}</Card>
        </div>
        <div className="min-w-0 space-y-6">
          <Card title="Team on duty" aside={<Link href="/staff" className="text-[13px] font-semibold text-accent hover:underline">Manage</Link>}>
            {team.length === 0 ? <p className="text-ink-2">No staff yet.</p> : team.map((s) => <div key={s.id} className="flex items-center gap-3 border-t border-line py-2.5 first:border-0 first:pt-0"><span className={`h-2.5 w-2.5 flex-none rounded-full ${s.onDuty ? "bg-ok" : "bg-line"}`} aria-hidden /><div className="min-w-0 flex-1"><p className="truncate font-semibold">{s.name}</p><p className="text-xs text-ink-2">{s.role.replace("_", " ").toLowerCase()}{s.role === "WAITER" ? ` · tables ${s.tables.join(", ") || "none"}` : ""}</p></div><div className="text-right text-xs"><p className={s.onDuty ? "font-semibold text-ok" : "text-muted"}>{s.onDuty ? `On duty${s.since ? ` · since ${clock(s.since)}` : ""}` : "Off duty"}</p><p className="text-ink-2">{formatDuration(s.workedMs + (s.onDuty ? 0 : 0))} today</p></div></div>)}</Card>
          <Card title="Menu & stock health">
            <p className="font-semibold">{soldOut.length} sold out</p><p className="mb-3 text-xs text-ink-2">{soldOut.map((p) => p.name).join(", ") || "Everything is available."}</p><p className="font-semibold">{low.length} low on stock</p><p className="text-xs text-ink-2">{low.map((i) => i.name).join(", ") || "Stock levels are fine (or inventory isn’t on your plan)."}</p></Card>
          {q.data && q.data.popularItems.length > 0 && <Card title="Popular today">{q.data.popularItems.map((p) => <div key={p.name} className="flex justify-between border-t border-line py-2 first:border-0 first:pt-0"><span>{p.name}</span><span className="tabular-nums text-ink-2">{p.quantity}</span></div>)}</Card>}
        </div>
      </div>
    </>
  );
}
