"use client";
import { useEffect, useState } from "react";
import { Maximize, Receipt, Zap } from "lucide-react";
import type { LiveOrder, TableRequest, WaiterInfo } from "@repo/types";
import { Badge, Button, ConnectionStatus, EmptyState, Skeleton, StatusBadge, cn } from "@repo/ui";
import { AccountMenu, BillDialog, LoginGate, NotificationTray, SoundBanner, SoundControl, api, clock, minutesSince, useLive, useNotifications, useNow, useSound, type BillTarget } from "@repo/live";

const act = "h-14 rounded-field px-5 text-lg font-semibold", REQ: Record<TableRequest["type"], string> = { CALL_WAITER: "Waiter called", BILL: "Bill requested", ASSIST: "Needs help" };
function Ticket({ o, now, urgent, children }: { o: LiveOrder; now: number; urgent?: boolean; children?: React.ReactNode }) {
  const waited = o.readyAt && o.status === "READY" ? minutesSince(o.readyAt, now) : 0;
  return (
    <article aria-label={`Order ${o.number}`} className={cn("rounded-card border-2 bg-surface p-5", urgent ? "border-bad" : o.status === "READY" ? "border-ok" : "border-line")}>
      <div className="flex items-start justify-between gap-3"><div><p className="text-5xl font-bold leading-none">{o.number}</p><p className="mt-2 text-2xl font-semibold">{o.where}</p>{o.type === "TAKEAWAY" && <p className="text-lg text-ink-2">{o.customer}</p>}</div><StatusBadge status={o.status} /></div>
      <p className={cn("mt-3 text-base", urgent ? "font-bold text-bad" : "text-ink-2")}>{o.status === "READY" && o.readyAt ? (urgent ? `Waiting ${waited} min. Assign a waiter now` : `Ready ${waited} min ago (${clock(o.readyAt)})`) : o.completedAt ? `Done at ${clock(o.completedAt)}` : `Placed ${clock(o.createdAt)}`}{o.waiter && ` · Waiter: ${o.waiter}${o.status === "OUT_FOR_DELIVERY" ? (o.pickedUpAt ? " (collected)" : " (not collected yet)") : ""}`}</p>
      {children && <div className="mt-4 flex flex-wrap items-center gap-3">{children}</div>}
    </article>
  );
}
function Desk({ restaurant, branches, name, role, logout }: { restaurant: string; branches: { id: string; name: string }[]; name: string; role: string; logout: () => void }) {
  const [branch, setBranch] = useState(branches[0]?.id ?? ""), { orders, waiters, requests, sessions, notifications, autoAssign, tenantName, loading, connected } = useLive(branch), now = useNow(5000), sound = useSound("counter");
  const [err, setErr] = useState(""), [bill, setBill] = useState<BillTarget | null>(null);
  useNotifications(notifications, loading, { sound, nag: ["ESCALATION"], nagMs: 30000 });
  const ready = orders.filter((o) => o.status === "READY").sort((a, b) => (a.readyAt ?? 0) - (b.readyAt ?? 0)), out = orders.filter((o) => o.status === "OUT_FOR_DELIVERY");
  const done = orders.filter((o) => o.status === "COMPLETED").sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, 5), cooking = orders.filter((o) => ["CONFIRMED", "PREPARING", "PARTIALLY_READY"].includes(o.status));
  const onDuty = waiters.filter((w) => w.onDuty), stale = ready.filter((o) => o.type === "DINE_IN" && o.readyAt && now - o.readyAt > 60000), openReq = requests.filter((r) => r.status !== "RESOLVED");
  useEffect(() => { document.title = ready.length ? `(${ready.length}) Ready · Counter` : "Counter display"; }, [ready.length]);
  const call = async (path: string, body: unknown) => { const r = await api(path, body); setErr(r.ok ? "" : r.message); };
  const ranked = [...onDuty].sort((a, b) => a.load - b.load), branchName = branches.find((b) => b.id === branch)?.name ?? "";
  const H = ({ t, n }: { t: string; n: number }) => <h2 className="mb-4 text-3xl font-bold">{t} <span className="text-2xl font-semibold text-ink-2">{n}</span></h2>;
  const chip = (w: WaiterInfo) => <span key={w.id} className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[14px] font-semibold", w.onDuty ? "border-ok bg-ok-bg text-ok" : "border-line text-muted")}><span className={cn("h-2 w-2 rounded-full", w.onDuty ? "bg-ok" : "bg-muted")} />{w.name}<span className="font-normal">{w.onDuty ? `${w.load} active` : "off duty"}</span></span>;
  return (
    <div className="min-h-screen pt-[env(safe-area-inset-top)]">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line bg-surface px-6 py-4">
        <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-card bg-accent text-xl font-bold text-accent-ink" aria-hidden>{(restaurant || tenantName)[0]?.toUpperCase()}</span><div><p className="text-xl font-bold leading-tight">{restaurant || tenantName}</p><p className="text-sm text-ink-2">Counter · {branches.length > 1 ? <select aria-label="Branch" value={branch} onChange={(e) => setBranch(e.target.value)} className="rounded-control border border-line px-1.5 font-semibold">{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select> : branchName} · {cooking.length} in kitchen</p></div></div>
        <button onClick={() => void call("/api/settings/auto-assign", { on: !autoAssign })} aria-pressed={autoAssign} className={cn("flex h-12 items-center gap-2 rounded-field border-2 px-4 font-semibold", autoAssign ? "border-accent bg-accent-soft text-accent" : "border-line")}><Zap size={18} aria-hidden />Auto-assign waiters: {autoAssign ? "ON" : "OFF"}</button>
        <div className="ml-auto flex flex-wrap items-center gap-4"><ConnectionStatus connected={connected} /><span className="text-2xl font-semibold tabular-nums">{clock(now)}</span><SoundControl sound={sound} kind="ready" />
          <button aria-label="Toggle full screen" title="Full screen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} className="grid h-11 w-11 place-items-center rounded-field border border-line"><Maximize size={20} /></button><AccountMenu name={name} role={role} logout={logout} /></div>
      </header>
      <SoundBanner sound={sound} />
      {stale.length > 0 && <p role="alert" className="bg-bad px-4 py-2 text-center text-lg font-bold text-white">{stale.length} order{stale.length > 1 ? "s" : ""} waiting over a minute with no waiter. Assign now</p>}
      {err && <p role="alert" className="bg-bad px-4 py-2 text-center font-semibold text-white">{err}</p>}
      {!connected && <p className="bg-warn-bg px-4 py-2 text-center font-semibold text-warn">{loading ? "Connecting to the server…" : "Connection lost. Reconnecting…"}</p>}
      <div className="space-y-3 px-6 pt-4"><NotificationTray items={notifications} big max={4} />
        <div className="flex flex-wrap items-center gap-2"><span className="text-[13px] font-semibold text-ink-2">Waiters</span>{waiters.length ? waiters.map(chip) : <span className="text-bad">No waiter accounts for this branch</span>}{onDuty.length === 0 && waiters.length > 0 && <Badge tone="bad">Nobody is on duty</Badge>}</div></div>
      <main className="grid gap-6 p-6 xl:grid-cols-3">
        {loading ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-96" />) : <>
          <section aria-label="Ready for pickup"><H t="Ready for pickup" n={ready.length} /><div className="space-y-4">
            {ready.length === 0 && <EmptyState title="Nothing ready" text="Orders appear here, with a chime, when the kitchen finishes them." />}
            {ready.map((o) => { const late = o.type === "DINE_IN" && !!o.readyAt && now - o.readyAt > 60000; return (
              <Ticket key={o.id} o={o} now={now} urgent={late}>
                {o.type === "DINE_IN" ? <>
                  {ranked.length === 0 ? <p className="font-semibold text-bad">No waiter on duty. Ask one to start their shift.</p> : <>
                    <Button variant="primary" className={cn(act, "gap-2")} onClick={() => call(`/api/orders/${o.id}/assign`, { waiter: ranked[0]!.name })}><Zap size={18} aria-hidden />Assign · {ranked[0]!.name}</Button>
                    {ranked.slice(1).map((w) => <Button key={w.id} className={act} onClick={() => call(`/api/orders/${o.id}/assign`, { waiter: w.name })}>{w.name}<span className="text-sm font-normal text-ink-2">{w.load} active</span></Button>)}</>}</>
                  : <><Button variant="primary" className={act} onClick={() => call(`/api/orders/${o.id}/complete`, {})}>Mark collected</Button><Button className={cn(act, "gap-2")} onClick={() => setBill({ orderId: o.id, title: `${o.number} · ${o.where}`, branch: branchName })}><Receipt size={18} aria-hidden />Bill</Button></>}
              </Ticket>); })}</div></section>
          <section aria-label="Assigned for delivery"><H t="With waiters" n={out.length} /><div className="space-y-4">
            {out.length === 0 && <EmptyState title="No deliveries in progress" text="Assigned orders show here until delivered." />}
            {out.map((o) => <Ticket key={o.id} o={o} now={now}><Button variant="primary" className={act} onClick={() => call(`/api/orders/${o.id}/complete`, {})}>Mark delivered</Button></Ticket>)}</div></section>
          <section aria-label="Recently completed"><H t="Recently completed" n={done.length} /><div className="space-y-4">{done.length === 0 && <EmptyState title="Nothing completed yet" text="Collected and delivered orders show here." />}{done.map((o) => <Ticket key={o.id} o={o} now={now} />)}</div></section></>}
      </main>
      {!loading && <section aria-label="Tables and bills" className="px-6 pb-10"><h2 className="mb-4 text-3xl font-bold">Tables &amp; bills <span className="text-2xl font-semibold text-ink-2">{sessions.length}</span></h2>
        {sessions.length === 0 ? <EmptyState title="No open tables" text="Tables with orders appear here so you can bill them." /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{sessions.map((s) => { const wants = openReq.some((r) => r.table === s.table && r.type === "BILL" && r.branchId === s.branchId); return (
          <div key={s.id} className={cn("rounded-card border-2 bg-surface p-4", wants ? "border-info" : "border-line")}><div className="flex items-start justify-between"><p className="text-3xl font-bold">Table {String(s.table).padStart(2, "0")}</p>{wants && <Badge tone="info" icon={Receipt}>Wants the bill</Badge>}</div>
            <p className="mt-1 text-ink-2">{s.orders} order{s.orders > 1 ? "s" : ""} · since {clock(s.openedAt)}{s.pending > 0 && ` · ${s.pending} not served`}</p><p className="mt-2 text-2xl font-bold">₹{s.total.toLocaleString("en-IN")}</p>
            <Button variant={wants ? "primary" : "secondary"} className="mt-3 h-12 w-full justify-center gap-2 text-base" onClick={() => setBill({ sessionId: s.id, title: `Table ${String(s.table).padStart(2, "0")}`, branch: branchName })}><Receipt size={18} aria-hidden />{s.billNumber ? `Open bill ${s.billNumber}` : "Generate bill"}</Button></div>); })}</div>}
        {openReq.length > 0 && <div className="mt-8"><h2 className="mb-3 text-2xl font-bold">Table requests</h2><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{openReq.map((r) => (
          <div key={r.id} className={cn("rounded-card border p-4", r.escalated ? "border-bad bg-bad-bg" : "border-line bg-surface")}><p className="text-xl font-bold">Table {String(r.table).padStart(2, "0")} · {REQ[r.type]}</p><p className="text-ink-2">{r.assignedName ? `${r.assignedName}${r.status === "ACKNOWLEDGED" ? " is on the way" : " notified"}` : "Nobody assigned"} · {minutesSince(r.createdAt, now)} min</p>
            {(!r.assignedName || r.escalated) && ranked.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{ranked.map((w) => <Button key={w.id} className="h-10" onClick={() => call(`/api/requests/${r.id}/assign`, { userId: w.id })}>Assign {w.name}</Button>)}</div>}</div>))}</div></div>}</section>}
      <BillDialog target={bill} restaurant={restaurant || tenantName} onClose={() => setBill(null)} />
    </div>
  );
}
export default function CounterPage() {
  return <LoginGate roles={["COUNTER", "BRANCH_MANAGER", "OWNER"]} appName="the counter display">
    {({ user, tenant, logout }) => <Desk restaurant={tenant?.name ?? ""} branches={tenant?.branches ?? []} name={user.name} role={user.role} logout={logout} />}</LoginGate>;
}
