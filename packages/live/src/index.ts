import { useEffect, useRef, useState } from "react";
import type { AppNotification, DutyInfo, LiveOrder, LiveSnapshot, OpenSession, TableRequest, WaiterInfo } from "@repo/types";

/** Backend origin. Sign-in uses an HttpOnly cookie, so no token is ever stored in (or readable from) the browser. */
export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
/** Where each app lives. One sign-in (at the website) works for all of them because the session cookie is shared across ports/subdomains. */
export const APP_URLS = {
  website: process.env.NEXT_PUBLIC_WEBSITE_URL ?? "http://localhost:3006", customer: process.env.NEXT_PUBLIC_CUSTOMER_URL ?? "http://localhost:3000", admin: process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3001",
  kitchen: process.env.NEXT_PUBLIC_KITCHEN_URL ?? "http://localhost:3002", counter: process.env.NEXT_PUBLIC_COUNTER_URL ?? "http://localhost:3003", waiter: process.env.NEXT_PUBLIC_WAITER_URL ?? "http://localhost:3004", platform: process.env.NEXT_PUBLIC_PLATFORM_URL ?? "http://localhost:3005",
};
export const homeUrl = (home?: string) => APP_URLS[(home ?? "website") as keyof typeof APP_URLS] ?? APP_URLS.website;
export const loginUrl = (next?: string) => `${APP_URLS.website}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`;
/** Only our own apps are valid sign-in destinations (prevents open redirects). */
export const isAppUrl = (u: string) => Object.values(APP_URLS).some((base) => u === base || u.startsWith(base + "/") || u.startsWith(base + "?"));

type Result<T> = { ok: true; data: T } | { ok: false; message: string; code?: string; status: number };
export async function api<T>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Result<T>> {
  try {
    const res = await fetch(`${API}${path}`, { method: body === undefined ? "GET" : "POST", credentials: "include", cache: "no-store", headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await res.json();
    return j.success ? { ok: true, data: j.data as T } : { ok: false, message: j.error?.message ?? "Something went wrong.", code: j.error?.code, status: res.status };
  } catch { return { ok: false, message: "Can’t reach the server. Check your connection and try again.", status: 0 }; }
}

/* Short polling, not SSE: browsers allow only ~6 open connections per host, and several apps/tabs each holding live streams to the
   same dev server starve ordinary requests (login and menu loads hang). Production uses one WebSocket (Socket.IO) per app. */
function usePoll<T>(path: string | null, ms = 2000) {
  const [data, setData] = useState<T | null>(null), [connected, setConnected] = useState(false);
  useEffect(() => {
    setData(null); if (!path) return; let stop = false, timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try { const res = await fetch(`${API}${path}`, { cache: "no-store", credentials: "include" }), j = await res.json(); if (stop) return; if (j.success) { setData(j.data as T); setConnected(true); } else setConnected(false); }
      catch { if (!stop) setConnected(false); }
      if (!stop) timer = setTimeout(() => void tick(), ms);
    };
    void tick(); return () => { stop = true; clearTimeout(timer); };
  }, [path, ms]);
  return { data, connected };
}
/** Staff snapshot (needs a session). Every poll returns the full current state, so a dropped connection recovers by itself. */
export function useLive(branch = "") {
  const { data: snap, connected } = usePoll<LiveSnapshot>(`/api/snapshot?branch=${encodeURIComponent(branch)}`, 2000);
  return {
    orders: snap?.orders ?? ([] as LiveOrder[]), requests: snap?.requests ?? ([] as TableRequest[]), waiters: snap?.waiters ?? ([] as WaiterInfo[]), sessions: snap?.sessions ?? ([] as OpenSession[]), notifications: snap?.notifications ?? ([] as AppNotification[]),
    me: snap?.me ?? ({ onDuty: false, since: null, workedMs: 0 } as DutyInfo), tenantName: snap?.tenant.name ?? "", tenantStatus: snap?.tenant.status ?? "ACTIVE", stations: snap?.tenant.stations ?? ([] as string[]), autoAssign: snap?.tenant.autoAssign ?? true, serverNow: snap?.serverNow ?? 0,
    loading: snap === null, connected,
  };
}
export const ackNotifications = (ids: string[] | "all") => api("/api/notifications/ack", ids === "all" ? { all: true } : { ids });
export const formatDuration = (ms: number) => { const m = Math.max(0, Math.floor(ms / 60000)); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };
/** Customer view of ONE order only (never the staff snapshot). */
export function useOrderStream(id: string | null, auth: { k?: string; token?: string }) {
  const q = auth.k ? `k=${encodeURIComponent(auth.k)}` : `token=${encodeURIComponent(auth.token ?? "")}`;
  const { data, connected } = usePoll<LiveOrder>(id ? `/api/public/orders/${id}?${q}` : null, 2000);
  return { order: data, connected: id ? connected || data === null : true };
}
/** A table's current session (orders from this table only), keyed by the table's secret QR token. */
export function useTableSession<T>(token: string | null) { return usePoll<T>(token ? `/api/public/table?token=${encodeURIComponent(token)}` : null, 2000); }
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
/** Calls onChange(order, previousStatus) whenever an order is new or changes status. Skips the first snapshot. */
export function useOrderChanges(orders: LiveOrder[], loading: boolean, onChange: (o: LiveOrder, prev: string | undefined) => void) {
  const prev = useRef<Map<string, string> | null>(null), cb = useRef(onChange); cb.current = onChange;
  useEffect(() => {
    if (loading) return;
    const next = new Map(orders.map((o) => [o.id, o.status]));
    if (prev.current) for (const o of orders) { const p = prev.current.get(o.id); if (p !== o.status) cb.current(o, p); }
    prev.current = next;
  }, [orders, loading]);
}
export const minutesSince = (t: number, now: number) => Math.max(0, Math.floor((now - t) / 60000));
export const clock = (t: number) => new Date(t).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
export * from "./sound";
export * from "./notifications";
export * from "./billing";
export * from "./session";
export * from "./platform";
export * from "./gateway-form";
