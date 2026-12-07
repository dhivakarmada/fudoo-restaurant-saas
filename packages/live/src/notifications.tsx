"use client";
import { useEffect, useRef } from "react";
import { BellRing, ChefHat, Check, Receipt, TriangleAlert, Truck, UtensilsCrossed } from "lucide-react";
import type { AppNotification, NotifKind } from "@repo/types";
import { cn } from "@repo/ui";
import { ackNotifications } from "./index";
import { notifyUser, type Chime, type useSound } from "./sound";

const CHIME: Record<NotifKind, Chime> = { ORDER_NEW: "order", READY: "ready", ASSIGNED: "pickup", REQUEST: "pickup", REQUEST_INFO: "pickup", BILL_REQUEST: "ready", ESCALATION: "urgent" };
const PRIORITY: NotifKind[] = ["ESCALATION", "ASSIGNED", "REQUEST", "ORDER_NEW", "READY", "BILL_REQUEST", "REQUEST_INFO"];
/** Plays a distinct chime for every NEW notification and re-alerts (nag) while important ones stay unacknowledged.
 *  Notifications live on the server until acknowledged, so a missed poll, a closed tab or a reload can never lose one. */
export function useNotifications(notifs: AppNotification[], loading: boolean, o: { sound: ReturnType<typeof useSound>; quiet?: NotifKind[]; nag?: NotifKind[]; nagMs?: number; onNew?: (n: AppNotification) => void }) {
  const seen = useRef<Set<string> | null>(null), cb = useRef(o); cb.current = o;
  useEffect(() => {
    if (loading) return;
    if (seen.current === null) { seen.current = new Set(notifs.map((n) => n.id)); return; }
    const fresh = notifs.filter((n) => !seen.current!.has(n.id)); fresh.forEach((n) => seen.current!.add(n.id));
    if (!fresh.length) return;
    const loud = fresh.filter((n) => !cb.current.quiet?.includes(n.kind)); const top = [...loud].sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind))[0];
    if (top) { cb.current.sound.play(CHIME[top.kind]); notifyUser(top.title, top.body); }
    fresh.forEach((n) => cb.current.onNew?.(n));
  }, [notifs, loading]);
  const nagKinds = o.nag, nagMs = o.nagMs ?? 30000, pending = nagKinds ? notifs.filter((n) => nagKinds.includes(n.kind)) : [];
  useEffect(() => {
    if (!pending.length) return; const t = setInterval(() => { const top = [...pending].sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind))[0]; if (top) cb.current.sound.play(top.kind === "ORDER_NEW" ? "order" : "urgent"); }, nagMs);
    return () => clearInterval(t);
  }, [pending.length, nagMs]); // eslint-disable-line react-hooks/exhaustive-deps
}
const ICON: Record<NotifKind, typeof BellRing> = { ORDER_NEW: ChefHat, READY: Check, ASSIGNED: Truck, REQUEST: UtensilsCrossed, REQUEST_INFO: BellRing, BILL_REQUEST: Receipt, ESCALATION: TriangleAlert };
const TONE: Record<NotifKind, string> = { ORDER_NEW: "border-warn bg-warn-bg text-warn", READY: "border-ok bg-ok-bg text-ok", ASSIGNED: "border-accent bg-accent-soft text-accent", REQUEST: "border-info bg-info-bg text-info", REQUEST_INFO: "border-line bg-surface-2 text-ink-2", BILL_REQUEST: "border-info bg-info-bg text-info", ESCALATION: "border-bad bg-bad-bg text-bad" };
/** Persistent list of unacknowledged notifications with a one-tap "Got it". */
export function NotificationTray({ items, onAct, big, max = 5 }: { items: AppNotification[]; onAct?: (n: AppNotification) => void; big?: boolean; max?: number }) {
  if (!items.length) return null;
  const list = [...items].sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind) || b.at - a.at).slice(0, max);
  return (
    <div role="region" aria-label="Alerts" className="space-y-2">
      {list.map((n) => { const I = ICON[n.kind]; return (
        <div key={n.id} role="alert" className={cn("flex items-center gap-3 rounded-card border-2 p-3", TONE[n.kind], big && "p-4")}>
          <I size={big ? 26 : 20} className="flex-none" aria-hidden /><div className="min-w-0 flex-1"><p className={cn("font-bold leading-tight", big ? "text-xl" : "text-base")}>{n.title}</p><p className={cn("opacity-90", big ? "text-base" : "text-[13px]")}>{n.body}</p></div>
          <button onClick={() => { void ackNotifications([n.id]); onAct?.(n); }} className={cn("flex-none rounded-field border border-current px-3 font-semibold", big ? "h-12 text-base" : "h-9 text-[13px]")}>Got it</button>
        </div>); })}
      {items.length > max && <p className="text-center text-xs text-ink-2">+{items.length - max} more alerts</p>}
    </div>
  );
}
