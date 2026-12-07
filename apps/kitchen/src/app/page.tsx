"use client";
import { useEffect, useState } from "react";
import { Clock, Columns3, History, LayoutGrid, LayoutPanelLeft, Maximize } from "lucide-react";
import type { LiveItem, LiveOrder } from "@repo/types";
import { Badge, ConnectionStatus, Dialog, EmptyState, Skeleton, StatusBadge, TextAreaField, cn } from "@repo/ui";
import { AccountMenu, LoginGate, NotificationTray, SoundBanner, SoundControl, api, clock, minutesSince, useLive, useNotifications, useNow, useSound } from "@repo/live";

const IN_KITCHEN = ["CONFIRMED", "PREPARING", "PARTIALLY_READY"], HANDOVER = [...IN_KITCHEN, "READY", "OUT_FOR_DELIVERY"], REASONS = ["Out of stock", "Kitchen is too busy", "Item unavailable"];
type Layout = "status" | "stations" | "grid";
const LAYOUTS: { id: Layout; label: string; icon: typeof Columns3 }[] = [{ id: "status", label: "By status", icon: Columns3 }, { id: "stations", label: "By station", icon: LayoutPanelLeft }, { id: "grid", label: "Compact grid", icon: LayoutGrid }];
const big = "h-14 rounded-field px-6 text-lg font-semibold transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
type Mode = "new" | "preparing" | "ready";

function OrderCard({ o, station, now, mode, act, onReject, compact }: { o: LiveOrder; station: string; now: number; mode: Mode; act: (path: string, body?: unknown) => void; onReject: () => void; compact?: boolean }) {
  const rel = o.items.filter((i) => station === "ALL" || i.station === station), by = new Map<string, LiveItem[]>(); rel.forEach((i) => by.set(i.station, [...(by.get(i.station) ?? []), i]));
  const elapsed = minutesSince(o.acceptedAt ?? o.createdAt, now), target = Math.max(...rel.map((i) => i.prep)), delayed = mode === "preparing" && elapsed > target;
  const fresh = o.status === "CONFIRMED" && o.items.every((i) => i.status === "PENDING") && now - o.createdAt < 4 * 60000;
  return (
    <article aria-label={`Order ${o.number}`} className={cn("rounded-card border-2 bg-surface p-4", delayed ? "border-bad" : mode === "new" || fresh ? "border-warn" : "border-line")}>
      <header className="mb-3 flex items-start justify-between gap-2">
        <div><p className={cn("font-bold leading-none", compact ? "text-3xl" : "text-4xl")}>{o.number}</p><p className="mt-1 text-lg font-semibold text-ink-2">{o.where}{o.type === "TAKEAWAY" && ` · ${o.customer}`}</p></div>
        <div className="flex flex-col items-end gap-1.5"><span className="flex items-center gap-1 text-lg font-semibold"><Clock size={16} aria-hidden />{elapsed} min</span>
          {fresh && <span className="animate-pulse rounded-full bg-warn px-2.5 py-0.5 text-xs font-bold text-bg">NEW · START COOKING</span>}{delayed && <Badge tone="bad" icon={Clock}>Delayed · target {target} min</Badge>}<StatusBadge status={o.status} /></div>
      </header>
      <div className="space-y-4">{[...by.entries()].map(([st, items]) => {
        const allReady = items.every((i) => i.status === "READY"), started = items.some((i) => i.status !== "PENDING");
        return (
          <section key={st}>
            {(station === "ALL" || by.size > 1) && <h3 className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-muted">{st}</h3>}
            <ul className="space-y-1.5">{items.map((i) => (
              <li key={i.id} className={cn(i.status === "READY" && "opacity-60")}><p className={cn("font-semibold leading-tight", compact ? "text-xl" : "text-2xl")}>{i.qty} × {i.name} {i.status === "READY" && <span className="text-base text-ok">✓</span>}</p>
                {i.mods.length > 0 && <p className="text-base text-ink-2">{i.mods.join(" · ")}</p>}{i.note && <p className="mt-1 inline-block rounded-field bg-warn-bg px-2 py-0.5 text-base font-semibold text-warn">Note: {i.note}</p>}</li>))}</ul>
            {mode === "preparing" && !allReady && o.status !== "PENDING_CONFIRMATION" && <button onClick={() => act(`/api/orders/${o.id}/stations/${encodeURIComponent(st)}`, { status: started ? "READY" : "PREPARING" })} className={cn(big, "mt-3 w-full", started ? "bg-ok text-bg" : "bg-accent text-accent-ink")}>{started ? "Mark ready" : "Start preparing"}{by.size > 1 ? ` · ${st}` : ""}</button>}
          </section>);
      })}</div>
      {mode === "new" && <div className="mt-4 grid grid-cols-2 gap-3"><button onClick={() => act(`/api/orders/${o.id}/accept`, {})} className={cn(big, "bg-accent text-accent-ink")}>Accept</button><button onClick={onReject} className={cn(big, "border border-bad text-bad hover:bg-bad-bg")}>Reject</button></div>}
      {mode === "ready" && <p className="mt-3 text-lg font-semibold text-ok">{o.status === "OUT_FOR_DELIVERY" ? `With ${o.waiter}` : "Ready for dispatch"}</p>}
    </article>
  );
}
const Col = ({ title, count, children, tone }: { title: string; count: number; children: React.ReactNode; tone?: string }) => <section aria-label={title} className="min-w-0"><h2 className="mb-3 flex items-center gap-2 text-xl font-bold">{title}<span className={cn("rounded-full px-2.5 text-base font-semibold", tone ?? "bg-surface-2 text-ink-2")}>{count}</span></h2><div className="space-y-4">{children}</div></section>;

function Board({ restaurant, branches, userName, role, logout }: { restaurant: string; branches: { id: string; name: string }[]; userName: string; role: string; logout: () => void }) {
  const [branch, setBranch] = useState(branches[0]?.id ?? ""), { orders, stations, notifications, loading, connected, tenantName } = useLive(branch), now = useNow(), sound = useSound("kitchen");
  const [layout, setLayout] = useState<Layout>("status"), [station, setStation] = useState("ALL"), [err, setErr] = useState(""), [rej, setRej] = useState<string | null>(null), [reason, setReason] = useState(""), [hist, setHist] = useState(false);
  useEffect(() => { try { const l = localStorage.getItem("kitchen:layout") as Layout | null; if (l && LAYOUTS.some((x) => x.id === l)) setLayout(l); } catch { /* ignore */ } }, []);
  const pick = (l: Layout) => { setLayout(l); try { localStorage.setItem("kitchen:layout", l); } catch { /* ignore */ } };
  useNotifications(notifications, loading, { sound, nag: ["ORDER_NEW", "ESCALATION"], nagMs: 25000 });
  const act = async (path: string, body?: unknown) => { const r = await api(path, body); if (!r.ok) setErr(r.message); };
  useEffect(() => { if (!err) return; const t = setTimeout(() => setErr(""), 4000); return () => clearTimeout(t); }, [err]);
  const rel = (o: LiveOrder, st = station) => o.items.filter((i) => st === "ALL" || i.station === st), mine = (st = station) => orders.filter((o) => rel(o, st).length > 0);
  const fresh = (st = station) => mine(st).filter((o) => o.status === "PENDING_CONFIRMATION").sort((a, b) => a.createdAt - b.createdAt);
  const cooking = (st = station) => mine(st).filter((o) => IN_KITCHEN.includes(o.status) && rel(o, st).some((i) => i.status !== "READY")).sort((a, b) => a.createdAt - b.createdAt);
  const ready = (st = station) => mine(st).filter((o) => HANDOVER.includes(o.status) && rel(o, st).every((i) => i.status === "READY")).sort((a, b) => b.createdAt - a.createdAt);
  const closed = orders.filter((o) => ["COMPLETED", "CANCELLED", "REJECTED"].includes(o.status)).slice(0, 15), waiting = orders.filter((o) => o.status === "PENDING_CONFIRMATION").length;
  useEffect(() => { document.title = waiting ? `(${waiting}) New orders · Kitchen` : "Kitchen display"; }, [waiting]);
  const confirmReject = async () => { if (!rej) return; if (reason.trim().length < 3) { setErr("Give a short reason."); return; } await act(`/api/orders/${rej}/reject`, { reason: reason.trim() }); setRej(null); setReason(""); };
  const card = (o: LiveOrder, mode: Mode, st = station, compact = false) => <OrderCard key={`${o.id}-${st}`} o={o} station={st} now={now} mode={mode} act={act} compact={compact} onReject={() => { setRej(o.id); setReason(""); }} />;
  const name = restaurant || tenantName || "Kitchen", branchName = branches.find((b) => b.id === branch)?.name ?? "";
  const stationList = stations.length ? stations : [...new Set(orders.flatMap((o) => o.items.map((i) => i.station)))];
  return (
    <div className="flex min-h-screen flex-col pt-[env(safe-area-inset-top)]">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <div className="flex items-center gap-3"><span className="grid h-11 w-11 flex-none place-items-center rounded-card bg-accent text-xl font-bold text-accent-ink" aria-hidden>{name[0]?.toUpperCase()}</span>
            <div className="min-w-0"><p className="truncate text-lg font-bold leading-tight">{name}</p><p className="flex items-center gap-1.5 text-[13px] text-ink-2">Kitchen{branches.length > 1 ? <select aria-label="Branch" value={branch} onChange={(e) => setBranch(e.target.value)} className="rounded-control border border-line bg-surface-2 px-1.5 py-0.5 font-semibold text-ink">{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select> : <> · {branchName}</>}</p></div></div>
          <div role="group" aria-label="Layout" className="flex overflow-hidden rounded-field border border-line">{LAYOUTS.map((l) => <button key={l.id} onClick={() => pick(l.id)} aria-pressed={layout === l.id} title={l.label} className={cn("flex h-11 items-center gap-1.5 px-3 text-[13px] font-semibold", layout === l.id ? "bg-accent text-accent-ink" : "hover:bg-surface-2")}><l.icon size={18} aria-hidden /><span className="hidden xl:inline">{l.label}</span></button>)}</div>
          <div className="ml-auto flex flex-wrap items-center gap-3"><ConnectionStatus connected={connected} /><span className="text-xl font-semibold tabular-nums">{clock(now)}</span><SoundControl sound={sound} kind="order" />
            <button onClick={() => setHist(true)} aria-label="Order history" title="Order history" className="grid h-11 w-11 place-items-center rounded-field border border-line"><History size={20} /></button>
            <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} aria-label="Toggle full screen" title="Full screen" className="grid h-11 w-11 place-items-center rounded-field border border-line"><Maximize size={20} /></button>
            <AccountMenu name={userName} role={role} logout={logout} /></div>
        </div>
        {layout !== "stations" && stationList.length > 0 && <div className="flex gap-2 overflow-x-auto border-t border-line px-4 py-2" role="tablist" aria-label="Stations">{["ALL", ...stationList].map((s) => <button key={s} role="tab" aria-selected={station === s} onClick={() => setStation(s)} className={cn("h-10 whitespace-nowrap rounded-full border px-4 text-[14px] font-semibold", station === s ? "border-accent bg-accent text-accent-ink" : "border-line")}>{s === "ALL" ? "All stations" : s}</button>)}</div>}
      </header>
      <SoundBanner sound={sound} />
      {err && <p role="alert" className="bg-bad px-4 py-2 text-center font-semibold text-bg">{err}</p>}
      {!connected && <p className="bg-warn-bg px-4 py-2 text-center font-semibold text-warn">{loading ? "Connecting to the server…" : "Connection lost. Showing the last known orders; reconnecting…"}</p>}
      <div className="px-4 pt-3"><NotificationTray items={notifications.filter((n) => ["ORDER_NEW", "ESCALATION"].includes(n.kind))} big max={3} /></div>
      <main className="flex-1 p-4">
        {loading ? <div className="grid gap-4 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-96" />)}</div> : layout === "status" ? (
          <div className="grid gap-4 lg:grid-cols-3">
            <Col title="New" count={fresh().length} tone="bg-warn-bg text-warn">{fresh().length === 0 ? <EmptyState title="No new orders" text="New orders appear here with a sound." /> : fresh().map((o) => card(o, "new"))}</Col>
            <Col title="Preparing" count={cooking().length}>{cooking().length === 0 ? <EmptyState title="Nothing cooking" text="Accepted orders move here." /> : cooking().map((o) => card(o, "preparing"))}</Col>
            <Col title="Ready" count={ready().length} tone="bg-ok-bg text-ok">{ready().length === 0 ? <EmptyState title="Nothing waiting" text="Finished orders wait here for dispatch." /> : ready().map((o) => card(o, "ready"))}</Col>
          </div>
        ) : layout === "stations" ? (<>
          {fresh("ALL").length > 0 && <section aria-label="New orders" className="mb-5"><h2 className="mb-3 text-xl font-bold text-warn">New orders · accept to start</h2><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{fresh("ALL").map((o) => card(o, "new", "ALL", true))}</div></section>}
          <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${Math.min(stationList.length + 1, 5)}, minmax(260px, 1fr))`, overflowX: "auto" }}>
            <Col title="Ready" count={ready("ALL").length} tone="bg-ok-bg text-ok">{ready("ALL").length === 0 ? <p className="text-ink-2">Nothing waiting.</p> : ready("ALL").map((o) => card(o, "ready", "ALL", true))}</Col>
            {stationList.map((s) => <Col key={s} title={s} count={cooking(s).length}>{cooking(s).length === 0 ? <p className="text-ink-2">Nothing for this station.</p> : cooking(s).map((o) => card(o, "preparing", s, true))}</Col>)}
          </div></>
        ) : (
          <div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{[...fresh().map((o) => [o, "new"] as const), ...cooking().map((o) => [o, "preparing"] as const)].map(([o, m]) => card(o, m, station, true))}</div>
            {fresh().length + cooking().length === 0 && <EmptyState title="All clear" text="No active tickets right now." />}
            {ready().length > 0 && <><h2 className="mb-3 mt-8 text-xl font-bold text-ok">Ready · {ready().length}</h2><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{ready().map((o) => card(o, "ready", station, true))}</div></>}</div>
        )}
      </main>
      <Dialog open={!!rej} onClose={() => setRej(null)} title="Reject this order?" footer={<><button onClick={() => setRej(null)} className={cn(big, "h-12 border border-line")}>Keep order</button><button onClick={confirmReject} className={cn(big, "h-12 bg-bad text-bg")}>Reject order</button></>}>
        <div className="flex flex-wrap gap-2">{REASONS.map((r) => <button key={r} onClick={() => setReason(r)} className={cn("h-11 rounded-full border px-4 font-semibold", reason === r ? "border-accent bg-accent-soft text-accent" : "border-line")}>{r}</button>)}</div><TextAreaField label="Reason (shown to the customer)" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Dialog>
      <Dialog side open={hist} onClose={() => setHist(false)} title="Recent orders">{closed.length === 0 ? <p className="text-ink-2">No completed orders yet.</p> : closed.map((o) => <div key={o.id} className="flex items-center justify-between border-t border-line py-3 first:border-0"><div><p className="text-lg font-semibold">{o.number} · {o.where}</p><p className="text-xs text-ink-2">{o.items.length} items · {clock(o.createdAt)}</p></div><StatusBadge status={o.status} /></div>)}</Dialog>
    </div>
  );
}
export default function KitchenPage() {
  return <LoginGate roles={["CHEF", "BRANCH_MANAGER", "OWNER"]} appName="the kitchen display">
    {({ user, tenant, logout }) => <Board restaurant={tenant?.name ?? ""} branches={tenant?.branches ?? []} userName={user.name} role={user.role} logout={logout} />}</LoginGate>;
}
