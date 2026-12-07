"use client";
import { useEffect, useState } from "react";
import { Bell, ClipboardList, Home, LayoutGrid, Power, Receipt, User } from "lucide-react";
import type { LiveOrder, SessionUser, TableRequest } from "@repo/types";
import { Badge, Button, ConnectionStatus, EmptyState, Skeleton, StatusBadge, cn } from "@repo/ui";
import { AccountMenu, BillDialog, LoginGate, NotificationTray, SoundBanner, SoundControl, api, clock, formatDuration, minutesSince, useLive, useNotifications, useNow, useSound, type BillTarget } from "@repo/live";

type Tab = "home" | "orders" | "tables" | "requests" | "profile";
const NAV: { id: Tab; label: string; icon: typeof Home }[] = [{ id: "home", label: "Home", icon: Home }, { id: "orders", label: "Orders", icon: ClipboardList }, { id: "tables", label: "Tables", icon: LayoutGrid }, { id: "requests", label: "Requests", icon: Bell }, { id: "profile", label: "Profile", icon: User }];
const REQ: Record<TableRequest["type"], string> = { CALL_WAITER: "Waiter called", BILL: "Bill requested", ASSIST: "Needs assistance" };
const big = "h-14 w-full text-base";
const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-3 mt-6 text-xl font-bold first:mt-0">{children}</h2>;

function OrderCard({ o, now, children }: { o: LiveOrder; now: number; children?: React.ReactNode }) {
  return (
    <article className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-start justify-between"><div><p className="text-3xl font-bold leading-none">{o.number}</p><p className="mt-1 text-lg font-semibold">{o.where}</p></div><StatusBadge status={o.status} /></div>
      <p className="mt-2 text-ink-2">{o.items.map((i) => `${i.qty}× ${i.name}`).join(", ")}</p><p className="mt-1 text-xs text-ink-2">{o.readyAt ? `Ready ${minutesSince(o.readyAt, now)} min ago (${clock(o.readyAt)})` : `Placed ${clock(o.createdAt)}`}</p>
      {children && <div className="mt-3 space-y-2">{children}</div>}
    </article>
  );
}
function App({ user, restaurant, branchId, logout }: { user: SessionUser; restaurant: string; branchId: string; logout: () => void }) {
  const { orders, requests, sessions, notifications, me, serverNow, tenantName, loading, connected } = useLive(branchId), now = useNow(15000), sound = useSound("waiter");
  const [tab, setTab] = useState<Tab>("home"), [err, setErr] = useState(""), [bill, setBill] = useState<BillTarget | null>(null), [busy, setBusy] = useState(false);
  useNotifications(notifications, loading || !me.onDuty, { sound, nag: ["ASSIGNED", "REQUEST", "ESCALATION"], nagMs: 30000 });
  useEffect(() => { if (!err) return; const t = setTimeout(() => setErr(""), 3500); return () => clearTimeout(t); }, [err]);
  const call = async (path: string, body: unknown = {}) => { const r = await api(path, body); if (!r.ok) setErr(r.message); return r.ok; };
  const toggleDuty = async (on: boolean) => { setBusy(true); await call("/api/duty", { on }); setBusy(false); };
  const mine = user.role === "WAITER" ? user.tables : null, isMine = (n?: number) => (mine === null ? true : n !== undefined && mine.includes(n));
  const dine = orders.filter((o) => o.type === "DINE_IN" && isMine(o.table)), readyOrders = dine.filter((o) => o.status === "READY"), deliveries = orders.filter((o) => o.status === "OUT_FOR_DELIVERY" && o.waiterId === user.id);
  const myReq = requests.filter((r) => r.status !== "RESOLVED" && (user.role !== "WAITER" ? isMine(r.table) : r.assignedTo === user.id)), workedMs = me.workedMs + (me.onDuty ? Math.max(0, now - serverNow) : 0), restName = restaurant || tenantName;
  useEffect(() => { document.title = notifications.length ? `(${notifications.length}) Waiter` : "Waiter"; }, [notifications.length]);
  const tableNums = mine ?? [...new Set(dine.map((o) => o.table!))].sort((a, b) => a - b);

  const Ready = () => readyOrders.length === 0 ? <EmptyState title="Nothing waiting" text="Food for your tables that’s ready at the counter shows here." /> : <>{readyOrders.map((o) => <OrderCard key={o.id} o={o} now={now}><Button variant="primary" className={big} onClick={() => call(`/api/orders/${o.id}/assign`)}>Take delivery</Button></OrderCard>)}</>;
  const Deliveries = () => deliveries.length === 0 ? <EmptyState title="No active deliveries" text="Orders assigned to you appear here, with an alert." /> : <>{deliveries.map((o) => (
    <OrderCard key={o.id} o={o} now={now}>{!o.pickedUpAt ? <Button variant="primary" className={cn(big, "text-lg font-bold")} onClick={() => call(`/api/orders/${o.id}/pickup`)}>I’ve collected it from the counter</Button> : <Button variant="primary" className={cn(big, "text-lg font-bold uppercase tracking-wide")} onClick={() => call(`/api/orders/${o.id}/complete`)}>Mark as delivered</Button>}</OrderCard>))}</>;
  const Reqs = () => myReq.length === 0 ? <EmptyState title="No open requests" text="Requests from your tables appear here and are assigned to you automatically." /> : <>{myReq.map((r) => (
    <div key={r.id} className={cn("rounded-card border p-4", r.escalated ? "border-bad bg-bad-bg" : "border-line bg-surface")}><p className="text-lg font-semibold">Table {String(r.table).padStart(2, "0")} · {REQ[r.type]}</p><p className="text-ink-2">{minutesSince(r.createdAt, now)} min ago{r.status === "ACKNOWLEDGED" ? " · you’re on it" : ""}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">{r.status === "OPEN" ? <Button variant="primary" className="h-12" onClick={() => call(`/api/requests/${r.id}/ack`)}>I’m on my way</Button> : <span />}<Button className="h-12" onClick={() => call(`/api/requests/${r.id}/resolve`)}>Done</Button></div></div>))}</>;

  if (!me.onDuty && !loading) return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col px-4 pt-[env(safe-area-inset-top)]">
      <header className="flex items-center justify-between py-4"><div><p className="font-bold">{restName}</p><p className="text-xs text-ink-2">{user.name}</p></div><div className="flex items-center gap-2"><ConnectionStatus connected={connected} /><AccountMenu name={user.name} role={user.role} logout={logout} compact /></div></header>
      <main className="flex flex-1 flex-col items-center justify-center gap-4 text-center"><span className="grid h-20 w-20 place-items-center rounded-full bg-surface-2 text-muted"><Power size={36} aria-hidden /></span><h1 className="font-display text-3xl font-semibold">You’re off duty</h1><p className="max-w-xs text-ink-2">Start your shift to receive orders and table requests. Worked today: <b>{formatDuration(me.workedMs)}</b>.</p>
        {err && <p role="alert" className="text-bad">{err}</p>}<Button variant="primary" className="h-16 w-full max-w-xs justify-center text-lg" disabled={busy} onClick={() => toggleDuty(true)}>{busy ? "Starting…" : "Start my shift"}</Button><button onClick={logout} className="text-[13px] font-semibold text-ink-2">Sign out</button></main></div>);
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col pt-[env(safe-area-inset-top)]">
      <header className="flex items-center justify-between gap-2 px-4 py-3"><div className="min-w-0"><p className="truncate font-bold leading-tight">{restName}</p><p className="text-xs text-ink-2">{user.name}</p></div>
        <div className="flex items-center gap-2"><span className="rounded-full bg-ok-bg px-2.5 py-1 text-xs font-bold text-ok">On duty · {formatDuration(workedMs)}</span><ConnectionStatus connected={connected} /><AccountMenu name={user.name} role={user.role} logout={logout} compact /></div></header>
      <SoundBanner sound={sound} />
      <div className="space-y-2 px-4"><NotificationTray items={notifications} big />
        {err && <p role="alert" className="rounded-field bg-bad px-3 py-2 text-center font-semibold text-white">{err}</p>}{!connected && <p className="rounded-field bg-warn-bg px-3 py-2 text-center text-warn">{loading ? "Connecting…" : "Connection lost. Reconnecting…"}</p>}</div>
      <main className="flex-1 space-y-3 px-4 pb-28 pt-3">
        {loading ? <><Skeleton className="h-28" /><Skeleton className="h-28" /></> : <>
          {tab === "home" && <><div className="grid grid-cols-3 gap-2 text-center">{[["Ready", readyOrders.length], ["My deliveries", deliveries.length], ["Requests", myReq.length]].map(([k, v]) => <div key={k} className="rounded-card border border-line bg-surface p-3"><p className="text-3xl font-bold">{v}</p><p className="text-xs text-ink-2">{k}</p></div>)}</div><H>My deliveries</H><Deliveries />{readyOrders.length > 0 && <><H>Ready at the counter</H><Ready /></>}{myReq.length > 0 && <><H>Requests</H><Reqs /></>}</>}
          {tab === "orders" && <><H>My deliveries</H><Deliveries /><H>Ready at the counter</H><Ready /></>}
          {tab === "tables" && (tableNums.length === 0 ? <EmptyState title="No tables assigned" text="Ask your manager to assign tables to you." /> : <div className="grid grid-cols-2 gap-3">{tableNums.map((n) => {
            const act = dine.filter((o) => o.table === n && !["COMPLETED", "CANCELLED", "REJECTED"].includes(o.status)), s = sessions.find((x) => x.table === n), rq = requests.filter((r) => r.table === n && r.status !== "RESOLVED"), status = rq.some((r) => r.type === "BILL") ? "BILL_REQUESTED" : s ? "OCCUPIED" : "FREE";
            return <div key={n} className="rounded-card border border-line bg-surface p-4"><p className="text-3xl font-bold">{String(n).padStart(2, "0")}</p><p className="mb-2 text-xs text-ink-2">{act.length} active order{act.length === 1 ? "" : "s"}{s ? ` · ₹${s.total.toLocaleString("en-IN")}` : ""}</p><StatusBadge status={status} />
              {rq.length > 0 && <div className="mt-2"><Badge tone="warn" icon={Bell}>{rq.length} request{rq.length > 1 ? "s" : ""}</Badge></div>}{s && <Button className="mt-3 h-11 w-full justify-center gap-1.5" onClick={() => setBill({ sessionId: s.id, title: `Table ${String(n).padStart(2, "0")}` })}><Receipt size={16} aria-hidden />{s.billNumber ? "Open bill" : "Bill"}</Button>}</div>; })}</div>)}
          {tab === "requests" && <><H>Open requests</H><Reqs /></>}
          {tab === "profile" && <><H>{user.name}</H><p className="text-ink-2">{user.email}</p><p className="text-ink-2">Tables: {mine ? mine.join(", ") || "none assigned" : "all"}</p>
            <div className="rounded-card border border-line bg-surface p-4"><p className="font-semibold">Shift</p><p className="text-ink-2">On duty since {me.since ? clock(me.since) : "—"} · worked today {formatDuration(workedMs)}</p><Button className="mt-3 h-12 w-full justify-center" disabled={busy} onClick={() => toggleDuty(false)}>End my shift</Button></div>
            <H>Alerts</H><SoundControl sound={sound} kind="pickup" className="flex-wrap" /><p className="text-xs text-ink-2">Alerts stay on screen until you tap “Got it”, and repeat every 30 seconds so nothing is missed.</p><Button className="mt-4 h-12" onClick={logout}>Sign out</Button></>}
        </>}
      </main>
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-md grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        {NAV.map((n) => <button key={n.id} onClick={() => setTab(n.id)} aria-current={tab === n.id ? "page" : undefined} className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold", tab === n.id ? "text-accent" : "text-ink-2")}><n.icon size={22} aria-hidden />{n.label}{n.id === "requests" && myReq.length > 0 && <span className="absolute right-4 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] text-white">{myReq.length}</span>}{n.id === "orders" && deliveries.length + readyOrders.length > 0 && <span className="absolute right-4 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-ok px-1 text-[10px] text-white">{deliveries.length + readyOrders.length}</span>}</button>)}
      </nav>
      <BillDialog target={bill} restaurant={restName} onClose={() => setBill(null)} />
    </div>
  );
}
export default function WaiterPage() {
  return <LoginGate roles={["WAITER", "BRANCH_MANAGER", "OWNER"]} appName="the waiter app">
    {({ user, tenant, logout }) => <App user={user} restaurant={tenant?.name ?? ""} branchId={user.branchIds[0] ?? tenant?.branches[0]?.id ?? ""} logout={logout} />}</LoginGate>;
}
