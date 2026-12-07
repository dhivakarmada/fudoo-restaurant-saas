import { create } from "zustand";
import type { Plan } from "@repo/types";
import type { GatewayCfg } from "@repo/live";
import { api } from "@repo/live";
import { toast } from "./toast";

/* Everything here lives on the server (and is encrypted at rest): restaurants, plans, coupons, payments, audit, tickets, announcements, gateway settings. */
export type PlanId = string;
export interface Restaurant { id: string; name: string; owner: string; email: string; city: string; planId: string; status: string; rawStatus: string; branches: number; staff: number; tables: number; joined: string; trialEnds: string | null; periodEnds: string | null; mrr: number }
export interface Coupon { id: string; code: string; type: "PERCENT" | "FLAT"; value: number; maxUses: number; used: number; expires: string; plans: string[]; active: boolean }
export interface Payment { id: string; restaurant: string; amount: number; date: string; status: string; provider?: string; reference?: string }
export interface AuditEntry { id: string; at: string; actor: string; action: string; target: string }
export interface PlatformSettings { name: string; supportEmail: string; trialDays: number; maintenance: boolean; maintenanceMessage: string }
export interface Ticket { id: string; restaurant: string; subject: string; priority: "LOW" | "NORMAL" | "HIGH"; status: "OPEN" | "IN_PROGRESS" | "RESOLVED"; created: string; messages: { from: string; role: string; text: string; at: number }[] }
export interface Announcement { id: string; title: string; body: string; audience: string; published: boolean; date: string }
interface Remote { restaurants: Restaurant[]; plans: Plan[]; coupons: Coupon[]; payments: Payment[]; audit: AuditEntry[]; platform: PlatformSettings; tickets: Ticket[]; announcements: Announcement[]; gateway: GatewayCfg }
interface State extends Remote { loaded: boolean; error: string; load: () => Promise<void>; post: (path: string, body: unknown, ok?: string) => Promise<Remote | null> }
const emptyGateway: GatewayCfg = { provider: null, enabled: false, mode: "test", webhookUrl: "", fields: {}, providers: [] };
export const useStore = create<State>()((set) => ({
  loaded: false, error: "", restaurants: [], plans: [], coupons: [], payments: [], audit: [], tickets: [], announcements: [], gateway: emptyGateway, platform: { name: "fudoo", supportEmail: "", trialDays: 14, maintenance: false, maintenanceMessage: "" },
  load: async () => { const r = await api<Remote>("/api/platform/admin/state"); if (r.ok) set({ ...r.data, loaded: true, error: "" }); else set((s) => ({ loaded: true, error: s.restaurants.length ? "" : r.message })); },
  post: async (path, body, okMsg) => { const r = await api<Remote>(`/api/platform/admin/${path}`, body); if (!r.ok) { toast(r.message, "bad"); return null; } set({ ...r.data }); if (okMsg) toast(okMsg); return r.data; },
}));
