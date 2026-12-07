import { create } from "zustand";
import type { Plan, Storefront } from "@repo/types";
import { api } from "@repo/live";
import { toast } from "./toast";

/* Client cache of the restaurant's server data. Every write goes to the API, which enforces tenant isolation, role/branch scope,
   plan limits and feature gates, then the cache is reloaded. The UI never decides what is allowed. */
export type Food = "VEG" | "NON_VEG" | "EGG";
export type StaffRole = "OWNER" | "BRANCH_MANAGER" | "CHEF" | "COUNTER" | "WAITER";
export const ROLE_LABEL: Record<StaffRole, string> = { OWNER: "Owner", BRANCH_MANAGER: "Branch manager", CHEF: "Chef", COUNTER: "Counter staff", WAITER: "Waiter" };
export const ROLE_PERMS: Record<StaffRole, string> = { OWNER: "Everything", BRANCH_MANAGER: "Everything for their own branch(es)", CHEF: "Kitchen display only", COUNTER: "Counter display: dispatch and handover", WAITER: "Waiter app: assigned tables and deliveries" };
export interface Category { id: string; branchId: string; name: string; description: string; active: boolean }
export interface ModOption { id: string; name: string; price: number }
export interface ModGroup { id: string; name: string; required: boolean; min: number; max: number; options: ModOption[] }
export interface Product { id: string; branchId: string; name: string; description: string; categoryId: string; price: number; tax: number; food: Food; prep: number; stationId: string; groups: string[]; available: boolean; active: boolean; popular: boolean; imageUrl: string }
export interface Station { id: string; branchId: string; name: string; active: boolean }
export interface Table { id: string; branchId: string; number: string; capacity: number; status: "FREE" | "OCCUPIED" | "BILL_REQUESTED"; activeOrders: number; qrToken: string; qrActive: boolean }
export interface InvItem { id: string; branchId: string; name: string; unit: string; stock: number; reorder: number }
export interface Branch { id: string; name: string; address: string; phone: string; timezone: string; modes: ("DINE_IN" | "TAKEAWAY")[]; active: boolean }
export interface Staff { id: string; name: string; email: string; role: StaffRole; branchIds: string[]; tables: number[]; active: boolean; onDuty: boolean; since: number | null; workedMs: number }
export interface Profile { name: string; description: string; phone: string; currency: string; acceptOrders: boolean; autoAccept: boolean; autoAssign: boolean; pickupMinutes: number; serviceMode: "SELF" | "TABLE" | "HYBRID"; serviceChargePct: number; guestOrdering: boolean; hours: string; brand: { accent: string; cover: string; logo: string }; store: Storefront }
export interface Tenant { id: string; name: string; slug: string; status: string; planId: string; plan: Plan; trialEnds: number | null; periodEnds: number | null; usage: { branches: number; tables: number; products: number; staff: number } }
type Col = "branches" | "tables" | "categories" | "groups" | "products" | "stations" | "inventory";
interface Remote { tenant: Tenant; branches: Branch[]; tables: Table[]; categories: Category[]; groups: ModGroup[]; products: Product[]; stations: Station[]; inventory: InvItem[]; staff: Staff[]; profile: Profile }
interface State extends Partial<Remote> {
  loaded: boolean; error: string; load: () => Promise<void>; save: (col: Col, item: unknown) => Promise<boolean>;
  saveStaff: (s: Partial<Staff> & { name: string; email: string; role: StaffRole }) => Promise<{ ok: boolean; tempPassword?: string }>; toggleStaff: (id: string, active: boolean) => Promise<void>;
  tableQr: (id: string, action: "generate" | "regenerate" | "revoke") => Promise<boolean>; saveProfile: (p: Profile) => Promise<boolean>; changePlan: (planId: string) => Promise<boolean>;
  moveCategory: (id: string, dir: -1 | 1) => Promise<void>; copyMenu: (from: string, to: string) => Promise<number>; setDuty: (id: string, on: boolean) => Promise<void>; adjustStock: (item: InvItem, delta: number, reason: string) => Promise<void>;
}
export const newId = () => crypto.randomUUID();
export const useStore = create<State>()((set, get) => {
  const fail = (m: string) => { toast(m, "bad"); return false; };
  return {
    loaded: false, error: "",
    load: async () => { const r = await api<Remote>("/api/admin/state"); if (r.ok) set({ ...r.data, loaded: true, error: "" }); else set({ loaded: true, error: r.message }); },
    save: async (col, item) => { const r = await api(`/api/admin/${col}/save`, { item }); if (!r.ok) return fail(r.message); await get().load(); return true; },
    saveStaff: async (s) => { const r = await api<{ user: Staff; tempPassword?: string }>("/api/admin/staff/save", s); if (!r.ok) { fail(r.message); return { ok: false }; } await get().load(); return { ok: true, tempPassword: r.data.tempPassword }; },
    toggleStaff: async (id, active) => { const r = await api("/api/admin/staff/toggle", { id, active }); if (!r.ok) fail(r.message); else await get().load(); },
    tableQr: async (id, action) => { const r = await api("/api/admin/tables/qr", { id, action }); if (!r.ok) return fail(r.message); await get().load(); return true; },
    saveProfile: async (p) => { const r = await api("/api/admin/profile/save", p); if (!r.ok) return fail(r.message); await get().load(); return true; },
    changePlan: async (planId) => { const r = await api("/api/admin/plan", { planId }); if (!r.ok) return fail(r.message); await get().load(); return true; },
    copyMenu: async (from, to) => { const r = await api<{ copied: number }>("/api/admin/menu/copy", { from, to }); if (!r.ok) { fail(r.message); return -1; } await get().load(); return r.data.copied; },
    setDuty: async (id, on) => { const r = await api("/api/admin/staff/duty", { id, on }); if (!r.ok) fail(r.message); else await get().load(); },
    moveCategory: async (id, dir) => { await api("/api/admin/categories/move", { id, dir }); await get().load(); },
    adjustStock: async (item, delta, reason) => { if (item.stock + delta < 0) { toast("Stock can’t go below zero.", "bad"); return; } if (await get().save("inventory", { ...item, stock: Math.round((item.stock + delta) * 100) / 100 })) toast(`${item.name}: ${delta > 0 ? "+" : ""}${delta} ${item.unit} (${reason})`); },
  };
});
/** Parse "1-6, 9" into [1,2,3,4,5,6,9]. */
export function parseTables(s: string): number[] { const out = new Set<number>(); for (const part of s.split(",")) { const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/); if (!m) continue; const a = Number(m[1]), b = Number(m[2] ?? m[1]); for (let i = Math.min(a, b); i <= Math.max(a, b) && i < 1000; i++) out.add(i); } return [...out]; }
