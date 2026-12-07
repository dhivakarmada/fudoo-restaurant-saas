// fudoo dev backend. Stand-in for the production API: same rules, simpler infrastructure.
//   - Data is encrypted at rest (AES-256-GCM) in ./data/store.enc. Passwords are scrypt-hashed. Gateway keys are field-encrypted and never returned.
//   - Sessions are HttpOnly cookies (invisible to JavaScript/DevTools storage). One login works across every fudoo app on the same host.
//   - NOT hardened for the public internet: put it behind HTTPS and a real reverse proxy, set FUDOO_DATA_KEY, and replace with the NestJS service.
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, randomBytes } from "node:crypto";
import { decrypt, encrypt, hashPassword, hmac, loadMasterKey, maskPhone, normalizeKey, passwordProblem, phoneDigits, randomToken, recoveryKey, safeEqual, setMasterKey, sha256, sixDigits, tempPassword, verifyPassword } from "./lib/security.mjs";
import { createStore } from "./lib/persist.mjs";
import { DOCS, PROVIDERS, gateways, requiredFields, simulator } from "./lib/gateways.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4000, DAY = 864e5, HOUR = 36e5, now = () => Date.now(), uid = () => randomUUID(), PROD = process.env.NODE_ENV === "production";
const str = (v, n = 200) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, n);
const int = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };
const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "restaurant";
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 120;
const r2 = (n) => Math.round(n * 100) / 100;
const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const DATA_DIR = process.env.FUDOO_DATA_DIR || path.join(__dirname, "data");
setMasterKey(loadMasterKey(DATA_DIR));
const store = createStore(DATA_DIR);
const PUBLIC_API_URL = (process.env.PUBLIC_API_URL || `http://localhost:${PORT}`).replace(/\/$/, ""), CUSTOMER_URL = (process.env.CUSTOMER_URL || "http://localhost:3000").replace(/\/$/, ""), WEBSITE_URL = (process.env.WEBSITE_URL || "http://localhost:3006").replace(/\/$/, "");

/* ================= state ================= */
const platform = { name: "fudoo", supportEmail: "support@fudoo.com", trialDays: 14, maintenance: false, maintenanceMessage: "Scheduled maintenance is in progress. Ordering keeps working." };
const F = (o) => ({ inventory: false, waiterApp: false, onlinePayments: false, advancedReports: false, customBranding: false, ...o });
const plans = [
  { id: "starter", name: "Starter", tagline: "One restaurant, getting started", price: 1499, cycleDays: 30, trialDays: 14, branches: 1, staff: 5, tables: 15, products: 50, features: F({}), active: true, highlight: false },
  { id: "growth", name: "Growth", tagline: "Busy restaurants with a team", price: 3999, cycleDays: 30, trialDays: 14, branches: 4, staff: 25, tables: 80, products: 300, features: F({ inventory: true, waiterApp: true, onlinePayments: true, advancedReports: true }), active: true, highlight: true },
  { id: "enterprise", name: "Enterprise", tagline: "Groups, food courts and franchises", price: 24000, cycleDays: 30, trialDays: 30, branches: 999, staff: 999, tables: 999, products: 9999, features: F({ inventory: true, waiterApp: true, onlinePayments: true, advancedReports: true, customBranding: true }), active: true, highlight: false },
];
const coupons = [], payments = [], audit = [], users = [], tickets = [], announcements = [], subPayments = [], seenEvents = [];
const platformGateway = { provider: null, enabled: false, mode: "test", credsEnc: "", webhookKey: randomToken(12), updatedAt: 0 };
const tenants = new Map(), sessions = new Map(), orderIndex = new Map(), IDEM = new Map(), hits = new Map();
const buildDb = () => ({ v: 1, platform, plans, coupons, payments, audit, users, tickets, announcements, subPayments, seenEvents: seenEvents.slice(-2000), platformGateway, tenants: [...tenants.values()], sessions: Object.fromEntries(sessions) });
function hydrate(d) {
  Object.assign(platform, d.platform); for (const [arr, src] of [[plans, d.plans], [coupons, d.coupons], [payments, d.payments], [audit, d.audit], [users, d.users], [tickets, d.tickets], [announcements, d.announcements], [subPayments, d.subPayments], [seenEvents, d.seenEvents]]) arr.splice(0, arr.length, ...(src ?? []));
  Object.assign(platformGateway, d.platformGateway ?? {}); for (const t of d.tenants ?? []) { tenants.set(t.id, t); for (const o of t.orders ?? []) orderIndex.set(o.id, t); } for (const [k, v] of Object.entries(d.sessions ?? {})) sessions.set(k, v);
}
const log = (actor, action, target) => { audit.unshift({ id: uid(), at: new Date().toISOString().slice(0, 16).replace("T", " "), actor, action, target }); if (audit.length > 1000) audit.length = 1000; };
const limited = (key, max, ms) => { const n = now(), a = (hits.get(key) ?? []).filter((t) => n - t < ms); if (a.length >= max) { hits.set(key, a); return true; } a.push(n); hits.set(key, a); return false; };
const planOf = (t) => plans.find((p) => p.id === t.planId) ?? plans[0];
const tstatus = (t) => ((t.status === "TRIAL" && t.trialEnds < now()) || (t.status === "ACTIVE" && t.periodEnds && t.periodEnds < now()) ? "EXPIRED" : t.status);
const BLOCK = { SUSPENDED: "This workspace is suspended. Contact fudoo support.", INACTIVE: "This workspace has been deactivated. Contact fudoo support.", EXPIRED: "The subscription has ended. Renew to continue.", PENDING_PAYMENT: "Payment for this workspace hasn’t been completed yet." };
const couponCheck = (code, planId) => {
  const c = coupons.find((x) => x.code === str(code, 30).toUpperCase());
  if (!c || !c.active) return { error: "This coupon isn’t valid." };
  if (c.expires && new Date(c.expires + "T23:59:59") < new Date()) return { error: "This coupon has expired." };
  if (c.used >= c.maxUses) return { error: "This coupon has been fully used." };
  if (c.plans.length && !c.plans.includes(planId)) return { error: "This coupon doesn’t apply to the selected plan." };
  return { coupon: c };
};
const discountFor = (c, price) => (c.type === "PERCENT" ? Math.round((price * c.value) / 100) : Math.min(price, c.value));

/* ================= tenants + users ================= */
const duty = (u) => (u.duty ??= { on: false, since: null });
const defaultStorefront = () => ({ theme: "cream", font: "editorial", hero: "gradient", layout: "list", imageShape: "rounded", radius: "soft", showPopular: true, showImages: true, showPrepTime: false, showFoodType: true, categoryNav: "pills", welcome: "", banner: "", footer: "", social: { instagram: "", maps: "", website: "" } });
const emptyData = (name) => {
  const bid = uid();
  return {
    branches: [{ id: bid, name: "Main branch", address: "", phone: "", timezone: "Asia/Kolkata", modes: ["DINE_IN", "TAKEAWAY"], active: true }],
    tables: [], categories: [], groups: [], products: [], inventory: [], stations: [{ id: uid(), branchId: bid, name: "Main kitchen", active: true }],
    profile: { name, description: "", phone: "", hours: "", currency: "INR", acceptOrders: true, autoAccept: false, autoAssign: true, pickupMinutes: 20, serviceMode: "HYBRID", serviceChargePct: 0, guestOrdering: true, brand: { accent: "#52634A", cover: "", logo: "" }, store: defaultStorefront() },
  };
};
const blankTenant = (o) => ({ aliases: [], orders: [], requests: [], tableSessions: [], bills: [], notifications: [], shifts: [], onlinePayments: [], billSeq: 0, seq: 1000, gateway: { provider: null, enabled: false, mode: "test", credsEnc: "", webhookKey: randomToken(12), updatedAt: 0 }, ...o });
function uniqueSlug(base, selfId) { let s = base, n = 2; const taken = (x) => [...tenants.values()].some((t) => t.id !== selfId && (t.slug === x || t.aliases.includes(x))); while (taken(s)) s = `${base}-${n++}`; return s; }
const tenantBySlug = (slug) => [...tenants.values()].find((t) => t.slug === slug || t.aliases.includes(slug));
const emailTaken = (email, exceptId) => users.some((u) => u.email === email && u.id !== exceptId);
/** Creates a workspace and its owner. A password given by the owner is used as-is; otherwise a one-time temporary password is generated (and must be changed at first sign-in). */
async function createTenant(b) {
  const plan = plans.find((p) => p.id === b.planId && p.active); if (!plan) return { error: "Choose a valid plan." };
  const name = str(b.name, 80), owner = str(b.ownerName, 80), email = str(b.email, 120).toLowerCase(), phone = phoneDigits(b.phone);
  if (name.length < 2) return { error: "Enter the restaurant name." }; if (owner.length < 2) return { error: "Enter the owner’s name." }; if (!isEmail(email)) return { error: "Enter a valid email." }; if (phone.length < 10) return { error: "Enter a valid 10-digit mobile number." };
  const stale = users.find((u) => u.email === email && u.pendingUntil && u.pendingUntil < now()); if (stale) removeTenant(stale.tenantId);
  if (emailTaken(email)) return { error: "An account with this email already exists." };
  let temp = null, passHash; if (b.password) { const pr = passwordProblem(b.password); if (pr) return { error: pr }; passHash = await hashPassword(b.password); } else { temp = tempPassword(); passHash = await hashPassword(temp); }
  const id = uid(), pending = b.status === "PENDING_PAYMENT", buy = b.mode === "BUY";
  const t = blankTenant({ id, slug: uniqueSlug(slugify(name)), name, city: str(b.city, 60), planId: plan.id, status: pending ? "PENDING_PAYMENT" : buy ? "ACTIVE" : "TRIAL", createdAt: now(), trialEnds: buy ? null : now() + (plan.trialDays ?? platform.trialDays) * DAY, periodEnds: buy && !pending ? now() + plan.cycleDays * DAY : null, ownerName: owner, data: emptyData(name) });
  tenants.set(id, t);
  users.push({ id: uid(), tenantId: id, email, passHash, name: owner, role: "OWNER", branchIds: [], tables: [], active: !pending, mustChange: !!temp, phoneHash: hmac(phone, "phone"), pendingUntil: pending ? now() + DAY : 0, duty: { on: false, since: null } });
  return { tenant: t, email, tempPassword: temp };
}
function removeTenant(id) { tenants.delete(id); for (let i = users.length - 1; i >= 0; i--) if (users[i].tenantId === id) users.splice(i, 1); }
async function bootstrapPlatformAdmin() {
  const email = (process.env.FUDOO_ADMIN_EMAIL || "admin@fudoo.local").toLowerCase(); let pw = process.env.FUDOO_ADMIN_PASSWORD, generated = false; if (!pw) { pw = tempPassword(); generated = true; }
  users.push({ id: uid(), tenantId: null, email, passHash: await hashPassword(pw), name: "Platform Admin", role: "PLATFORM_ADMIN", branchIds: [], tables: [], active: true, mustChange: generated, phoneHash: "", duty: { on: false, since: null } });
  console.log(`\n  Platform admin created.\n    Email:    ${email}\n    ${generated ? `Password: ${pw}   (temporary: you will be asked to change it at first sign-in)` : "Password: taken from FUDOO_ADMIN_PASSWORD"}\n`);
}
const loaded = store.load(); if (loaded) hydrate(loaded);
if (!users.some((u) => u.role === "PLATFORM_ADMIN")) { await bootstrapPlatformAdmin(); store.mark(); }

/* ================= scope, notifications, duty ================= */
const branchOf = (t, id) => t.data.branches.find((b) => b.id === id);
const scopeOk = (u, branchId) => u.role === "OWNER" || u.role === "PLATFORM_ADMIN" || u.branchIds.includes(branchId);
const inBranch = (u, branchId) => u.role === "OWNER" || u.branchIds.includes(branchId);
const recipients = (t, branchId, roles) => users.filter((u) => u.tenantId === t.id && u.active && roles.includes(u.role) && inBranch(u, branchId)).map((u) => u.id);
function notify(t, ids, n) { const at = now(); for (const id of new Set(ids)) t.notifications.push({ id: uid(), userId: id, at, ackAt: null, ...n }); if (t.notifications.length > 800) t.notifications.splice(0, t.notifications.length - 800); }
const worked = (t, u, since) => t.shifts.filter((s) => s.userId === u.id && (s.end ?? now()) > since).reduce((sum, s) => sum + Math.max(0, (s.end ?? now()) - Math.max(s.start, since)), 0);
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
function setDuty(t, u, on) {
  if (on === !!duty(u).on) return;
  if (on) { u.duty = { on: true, since: now() }; t.shifts.push({ id: uid(), userId: u.id, start: now(), end: null }); }
  else { const s = [...t.shifts].reverse().find((x) => x.userId === u.id && !x.end); if (s) s.end = now(); u.duty = { on: false, since: null }; }
}
const waiterLoad = (t, u) => t.orders.filter((o) => o.waiterId === u.id && o.status === "OUT_FOR_DELIVERY").length + t.requests.filter((r) => r.assignedTo === u.id && r.status !== "RESOLVED").length;
/** Who should handle this? Prefer on-duty waiters responsible for the table (not overloaded), else the least-loaded on-duty waiter; ties go to whoever has waited longest. */
function pickWaiter(t, branchId, table, exclude = []) {
  const ws = users.filter((u) => u.tenantId === t.id && u.role === "WAITER" && u.active && duty(u).on && u.branchIds.includes(branchId) && !exclude.includes(u.id)); if (!ws.length) return null;
  const mine = ws.filter((u) => u.tables.includes(table) && waiterLoad(t, u) < 4), pool = mine.length ? mine : ws;
  return [...pool].sort((a, b) => waiterLoad(t, a) - waiterLoad(t, b) || (a.lastAssignedAt ?? 0) - (b.lastAssignedAt ?? 0))[0];
}

/* ================= menu, pricing ================= */
const openState = (t, branch) => { const s = tstatus(t); if (BLOCK[s]) return { open: false, reason: "This restaurant isn’t taking orders right now." }; if (!t.data.profile.acceptOrders) return { open: false, reason: "Online ordering is paused." }; if (branch && !branch.active) return { open: false, reason: "This branch is closed for orders." }; return { open: true }; };
function menuOf(t, branchId) {
  const d = t.data, prods = d.products.filter((p) => p.branchId === branchId && p.active), cats = d.categories.filter((c) => c.branchId === branchId && c.active && prods.some((p) => p.categoryId === c.id));
  return { categories: cats.map(({ id, name }) => ({ id, name })), groups: d.groups,
    items: prods.map((p) => ({ id: p.id, name: p.name, description: p.description, categoryId: p.categoryId, price: p.price, tax: p.tax, food: p.food, prep: p.prep, station: d.stations.find((s) => s.id === p.stationId)?.name ?? "Main kitchen", available: p.available, popular: !!p.popular, groupIds: p.groups, imageUrl: p.imageUrl || "" })) };
}
function price(t, branchId, body) {
  if (!Array.isArray(body.items) || !body.items.length) return { error: "Your cart is empty." };
  const menu = menuOf(t, branchId), items = [];
  for (const l of body.items) {
    const p = menu.items.find((x) => x.id === l.productId), qty = Number(l.quantity);
    if (!p || !Number.isInteger(qty) || qty < 1 || qty > 20) return { error: "One of the items is invalid." };
    if (!p.available) return { error: `${p.name} is sold out.` };
    const ids = Array.isArray(l.modifierIds) ? l.modifierIds : [], mods = []; let extra = 0;
    const groups = menu.groups.filter((g) => p.groupIds.includes(g.id));
    if (ids.some((id) => !groups.some((g) => g.options.some((o) => o.id === id)))) return { error: "An invalid option was selected." };
    for (const g of groups) { const chosen = g.options.filter((o) => ids.includes(o.id)); if (chosen.length < g.min || chosen.length > g.max) return { error: `Choose ${g.min === g.max ? g.max : `${g.min}–${g.max}`} for ${g.name} on ${p.name}.` }; for (const o of chosen) { extra += o.price; mods.push(o.name); } }
    items.push({ id: uid(), productId: p.id, name: p.name, qty, unitPrice: p.price + extra, taxRate: p.tax, station: p.station, prep: p.prep, modifierIds: ids, mods, note: str(l.note, 140) || undefined, status: "PENDING" });
  }
  const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0); let discount = 0, coupon;
  if (body.coupon) { if (str(body.coupon, 30).toUpperCase() === "WELCOME10") { discount = Math.round(subtotal * 0.1); coupon = "WELCOME10"; } else return { error: "This coupon isn’t valid." }; }
  const ratio = subtotal ? (subtotal - discount) / subtotal : 1, tax = Math.round(items.reduce((s, i) => s + i.unitPrice * i.qty * ratio * (i.taxRate / 100), 0));
  return { items, subtotal, discount, tax, total: subtotal - discount + tax, coupon };
}

/* ================= orders, assignment, sessions ================= */
const IN_KITCHEN = ["CONFIRMED", "PREPARING", "PARTIALLY_READY"], TERMINAL = ["COMPLETED", "CANCELLED", "REJECTED"], LIVE = (o) => !["CANCELLED", "REJECTED", "AWAITING_PAYMENT"].includes(o.status);
const setStatus = (o, s, reason) => { o.status = s; o.history.push({ status: s, at: now(), reason }); };
function assignTo(t, o, w) {
  o.waiter = w.name; o.waiterId = w.id; o.assignedAt = now(); o.pickedUpAt = null; o.escalated = false; w.lastAssignedAt = now(); setStatus(o, "OUT_FOR_DELIVERY");
  notify(t, [w.id], { kind: "ASSIGNED", title: `Pick up ${o.number}`, body: `${o.where} is ready at the counter`, orderId: o.id });
}
/** Automatic waiter assignment when food is ready. Returns true when assigned. */
function autoAssign(t, o) {
  if (o.type !== "DINE_IN" || o.status !== "READY" || !t.data.profile.autoAssign) return false;
  const w = pickWaiter(t, o.branchId, o.table);
  if (!w) { if (!o.noWaiterNotified) { o.noWaiterNotified = true; notify(t, [...recipients(t, o.branchId, ["COUNTER", "BRANCH_MANAGER"])], { kind: "ESCALATION", title: `No waiter on duty for ${o.where}`, body: `${o.number} is ready. Assign it by hand or ask a waiter to start their shift.`, orderId: o.id }); } return false; }
  assignTo(t, o, w); return true;
}
function recompute(t, o) {
  if (!IN_KITCHEN.includes(o.status)) return;
  if (o.items.every((i) => i.status === "READY")) { setStatus(o, "READY"); o.readyAt = now(); notify(t, recipients(t, o.branchId, ["COUNTER"]), { kind: "READY", title: `Ready: ${o.number}`, body: `${o.where}${o.type === "TAKEAWAY" ? ` · ${o.customer} is collecting` : ""}`, orderId: o.id }); autoAssign(t, o); }
  else if (o.items.some((i) => i.status === "READY") && o.status !== "PARTIALLY_READY") setStatus(o, "PARTIALLY_READY");
  else if (!o.items.some((i) => i.status === "READY") && o.items.some((i) => i.status === "PREPARING") && o.status !== "PREPARING") setStatus(o, "PREPARING");
}
function newOrder(t, o) { o.history = [{ status: o.status, at: o.createdAt }]; t.orders.push(o); orderIndex.set(o.id, t); return o; }
const clearOrderNotifs = (t, o, kinds) => { for (const n of t.notifications) if (n.orderId === o.id && !n.ackAt && (!kinds || kinds.includes(n.kind))) n.ackAt = now(); };
function openSession(t, branchId, table) { let s = t.tableSessions.find((x) => x.branchId === branchId && x.table === table && x.status === "OPEN"); if (!s) { s = { id: uid(), branchId, table, status: "OPEN", openedAt: now(), closedAt: null }; t.tableSessions.push(s); } return s; }
const sessionOrders = (t, s) => t.orders.filter((o) => o.sessionId === s.id);
/* ================= requests (call waiter / bill / help) ================= */
const REQ_LABEL = { CALL_WAITER: "Waiter called", BILL: "Bill requested", ASSIST: "Needs assistance" };
function createRequest(t, branch, table, type) {
  const r = { id: uid(), branchId: branch.id, table, type, status: "OPEN", createdAt: now(), assignedTo: null, assignedName: null, ackAt: null, escalated: false, reassigned: false };
  t.requests.push(r); const w = pickWaiter(t, branch.id, table), label = `Table ${String(table).padStart(2, "0")}`;
  if (w) { r.assignedTo = w.id; r.assignedName = w.name; w.lastAssignedAt = now(); notify(t, [w.id], { kind: "REQUEST", title: `${label}: ${REQ_LABEL[type]}`, body: "Go to the table now", requestId: r.id }); }
  notify(t, recipients(t, branch.id, ["BRANCH_MANAGER"]), { kind: "REQUEST_INFO", title: `${label}: ${REQ_LABEL[type]}`, body: w ? `Assigned to ${w.name}` : "No waiter on duty. Assign someone", requestId: r.id });
  if (type === "BILL") notify(t, recipients(t, branch.id, ["COUNTER"]), { kind: "BILL_REQUEST", title: `${label} wants the bill`, body: w ? `${w.name} is on the way` : "No waiter on duty", requestId: r.id });
  if (!w) notify(t, recipients(t, branch.id, ["COUNTER"]), { kind: "ESCALATION", title: `${label}: ${REQ_LABEL[type]}`, body: "No waiter on duty. Please attend", requestId: r.id });
  return r;
}
function reassignRequest(t, r, w) { r.assignedTo = w.id; r.assignedName = w.name; r.ackAt = null; w.lastAssignedAt = now(); notify(t, [w.id], { kind: "REQUEST", title: `Table ${String(r.table).padStart(2, "0")}: ${REQ_LABEL[r.type]}`, body: "Reassigned to you", requestId: r.id }); }

/* ================= billing ================= */
function buildBill(t, orders) {
  const prof = t.data.profile, act = orders.filter(LIVE); let sub = 0, disc = 0, tax = 0; const byRate = new Map(), lines = [];
  for (const o of act) {
    sub += o.subtotal; disc += o.discount; tax += o.tax; const ratio = o.subtotal ? (o.subtotal - o.discount) / o.subtotal : 1;
    for (const i of o.items) byRate.set(i.taxRate ?? 5, (byRate.get(i.taxRate ?? 5) ?? 0) + (i.unitPrice * i.qty * ratio * (i.taxRate ?? 5)) / 100);
    lines.push({ number: o.number, status: o.status, items: o.items.map((i) => ({ name: i.name, qty: i.qty, unitPrice: i.unitPrice, mods: i.mods, amount: i.unitPrice * i.qty })), subtotal: o.subtotal, discount: o.discount, tax: o.tax });
  }
  const groups = [...byRate.entries()].sort((a, b) => a[0] - b[0]).map(([rate, amount]) => ({ rate, amount: r2(amount) })); if (groups.length) { const gs = groups.reduce((s, g) => s + g.amount, 0); groups[groups.length - 1].amount = r2(groups[groups.length - 1].amount + (tax - gs)); }
  const sc = Math.round(((sub - disc) * prof.serviceChargePct) / 100), raw = sub - disc + tax + sc, total = Math.round(raw);
  return { orders: lines, orderIds: act.map((o) => o.id), subtotal: sub, discount: disc, tax, taxByRate: groups, serviceChargePct: prof.serviceChargePct, serviceCharge: sc, roundOff: r2(total - raw), total, currency: prof.currency, pending: act.filter((o) => o.status !== "COMPLETED").map((o) => ({ number: o.number, status: o.status })) };
}
function billTarget(t, b) {
  if (b.sessionId) { const s = t.tableSessions.find((x) => x.id === b.sessionId); if (!s) return { error: "Table session not found." }; return { s, orders: sessionOrders(t, s), branchId: s.branchId, table: s.table, key: { sessionId: s.id } }; }
  const o = t.orders.find((x) => x.id === b.orderId); if (!o) return { error: "Order not found." }; return { orders: [o], branchId: o.branchId, table: o.table, key: { orderId: o.id } };
}

/* ================= billing (table sessions + takeaway), including money already paid online ================= */
const onlineEntries = (t, orders) => orders.filter(LIVE).filter((o) => o.onlinePaid > 0).map((o) => { const p = t.onlinePayments.find((x) => x.id === o.paymentId); return { id: "on-" + o.id, method: "ONLINE", amount: r2(o.onlinePaid), reference: p?.gatewayPaymentId ?? "", at: p?.paidAt ?? now(), by: p?.provider ?? "online" }; });
function settle(t, bill, tg) { if (bill.status === "OPEN" && bill.paid >= bill.total - 0.001) { bill.status = "PAID"; bill.paidAt = now(); for (const o of tg.orders.filter(LIVE)) o.payment = "PAID"; if (tg.s) { tg.s.status = "CLOSED"; tg.s.closedAt = now(); } } }
function generateBill(t, u, body) {
  const tg = billTarget(t, body); if (tg.error) return tg; if (!scopeOk(u, tg.branchId)) return { error: "You can’t bill for that branch." };
  const calc = buildBill(t, tg.orders); if (!calc.orderIds.length) return { error: "There are no orders to bill." };
  const ex = t.bills.find((b) => b.status === "OPEN" && ((tg.key.sessionId && b.sessionId === tg.key.sessionId) || (tg.key.orderId && b.orderId === tg.key.orderId))), online = onlineEntries(t, tg.orders);
  if (ex) { const manual = ex.payments.filter((p) => p.method !== "ONLINE"); if (manual.length && ex.total !== calc.total) return { error: "Part of this bill is already paid but the orders changed. Ask a manager to review." }; ex.payments = [...online, ...manual]; ex.paid = r2(ex.payments.reduce((s, p) => s + p.amount, 0)); Object.assign(ex, calc, { updatedAt: now() }); settle(t, ex, tg); return { bill: ex }; }
  const d = new Date(); t.billSeq++;
  const bill = { id: uid(), number: `INV-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}-${String(t.billSeq).padStart(4, "0")}`, branchId: tg.branchId, table: tg.table ?? null, ...tg.key, createdAt: now(), createdBy: u.name, status: "OPEN", payments: online, paid: r2(online.reduce((s, p) => s + p.amount, 0)), ...calc };
  t.bills.push(bill); settle(t, bill, tg); return { bill };
}
function payBill(t, u, bill, b) {
  if (bill.status !== "OPEN") return { error: "This bill is already closed." };
  const tg = billTarget(t, bill), calc = buildBill(t, tg.orders);
  if (calc.total !== bill.total || calc.orderIds.join() !== bill.orderIds.join()) return { error: "The orders changed after this bill was made. Regenerate the bill." };
  const open = calc.pending; if (open.length && !(b.force && ["OWNER", "BRANCH_MANAGER"].includes(u.role))) return { error: `${open.map((p) => p.number).join(", ")} ${open.length > 1 ? "aren’t" : "isn’t"} served yet. Complete or cancel ${open.length > 1 ? "them" : "it"} first.` };
  const method = ["CASH", "UPI", "CARD"].includes(b.method) ? b.method : null; if (!method) return { error: "Choose a payment method." };
  const amount = num(b.amount, 0.01, 1e7); if (amount === null) return { error: "Enter the amount received." };
  const due = r2(bill.total - bill.paid); if (amount > due + 0.001) return { error: `Only ₹${due} is due.` };
  bill.payments.push({ id: uid(), method, amount: r2(amount), reference: str(b.reference, 40), at: now(), by: u.name }); bill.paid = r2(bill.paid + amount); settle(t, bill, tg); return { bill };
}

/* ================= online payments (each restaurant's OWN gateway account) ================= */
const maskVal = (v) => { const s = String(v ?? ""); return s.length > 12 ? `${s.slice(0, 8)}…${s.slice(-3)}` : s ? "•••" : ""; };
const credsOf = (g) => { try { return g.credsEnc ? JSON.parse(decrypt(g.credsEnc, "gateway")) : {}; } catch { return {}; } };
function gatewayView(g, webhookUrl) {
  const c = credsOf(g), prov = PROVIDERS[g.provider];
  return { provider: g.provider, enabled: !!g.enabled, mode: g.mode, updatedAt: g.updatedAt, webhookUrl, apiUrl: PUBLIC_API_URL,
    fields: Object.fromEntries((prov?.fields ?? []).map((f) => [f.key, { set: !!c[f.key], preview: f.secret ? "" : maskVal(c[f.key]) }])),
    providers: Object.entries(PROVIDERS).filter(([k]) => !(k === "simulator" && PROD)).map(([key, p]) => ({ key, label: p.label, fields: p.fields, docs: DOCS[key] ?? [] })) };
}
function saveGatewayConfig(g, b) {
  const provider = str(b.provider, 20); if (!PROVIDERS[provider] || (provider === "simulator" && PROD)) return { error: "Choose a payment provider." };
  const mode = b.mode === "live" ? "live" : "test", prev = provider === g.provider ? credsOf(g) : {}, next = {};
  for (const f of PROVIDERS[provider].fields) { const v = str(b.creds?.[f.key], 200); next[f.key] = v || prev[f.key] || (f.key === "clientVersion" ? "1" : ""); }
  const missing = requiredFields(provider).filter((k) => !next[k]);
  if (b.enabled && missing.length) return { error: `Fill in: ${missing.map((k) => PROVIDERS[provider].fields.find((f) => f.key === k).label).join(", ")}.` };
  if (provider === "razorpay" && next.keyId && !new RegExp(`^rzp_${mode}_`).test(next.keyId)) return { error: `A ${mode} Razorpay key starts with rzp_${mode}_. Check the Test/Live switch.` };
  Object.assign(g, { provider, mode, credsEnc: Object.keys(next).length ? encrypt(JSON.stringify(next), "gateway") : "", enabled: !!b.enabled, updatedAt: now() }); return {};
}
const centsOf = (rupees) => Math.round(rupees * 100);
async function startOnlinePayment(t, o, phone) {
  const g = t.gateway, a = gateways[g.provider], c = credsOf(g), prof = t.data.profile, receipt = "fd" + randomToken(9);
  const res = await a.createOrder(c, { amountPaise: centsOf(o.total), currency: prof.currency || "INR", receipt, mode: g.mode, notes: { order: o.number }, customer: { id: "c" + randomToken(5), phone: phoneDigits(phone), name: o.customer }, returnUrl: `${CUSTOMER_URL}/pay/return` });
  const p = { id: uid(), orderId: o.id, provider: g.provider, mode: g.mode, gatewayOrderId: res.gatewayOrderId, gatewayPaymentId: null, amount: o.total, currency: prof.currency || "INR", status: "CREATED", createdAt: now(), paidAt: null, refunds: [] };
  t.onlinePayments.push(p); o.paymentId = p.id; return { p, checkout: res.checkout };
}
function markPaid(t, p, ev = {}) {
  if (["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status)) return true;
  if (ev.amountPaise && ev.amountPaise !== centsOf(p.amount)) { p.status = "AMOUNT_MISMATCH"; log("gateway", "Payment amount mismatch (not credited)", `${p.provider} ${p.gatewayOrderId}`); return false; }
  p.status = "PAID"; p.paidAt = now(); p.gatewayPaymentId = ev.paymentId ?? p.gatewayPaymentId;
  const o = t.orders.find((x) => x.id === p.orderId); if (!o) return true; o.payment = "PAID"; o.onlinePaid = p.amount;
  if (o.status === "AWAITING_PAYMENT") { const auto = t.data.profile.autoAccept; setStatus(o, auto ? "CONFIRMED" : "PENDING_CONFIRMATION"); if (auto) o.acceptedAt = now(); notify(t, recipients(t, o.branchId, ["CHEF", "BRANCH_MANAGER"]), { kind: "ORDER_NEW", title: `New order ${o.number}`, body: `${o.where} · ${o.items.reduce((n, i) => n + i.qty, 0)} items · paid online${auto ? " · auto-accepted, start cooking" : ""}`, orderId: o.id, auto }); }
  return true;
}
function markFailed(t, p) { if (p.status !== "CREATED") return; p.status = "FAILED"; const o = t.orders.find((x) => x.id === p.orderId); if (o?.status === "AWAITING_PAYMENT") { o.payment = "FAILED"; o.hidden = true; setStatus(o, "CANCELLED", "Payment failed"); o.reason = "Payment failed"; } }
function seenEvent(id) { if (!id) return false; if (seenEvents.includes(id)) return true; seenEvents.push(id); return false; }
function applyEvent(t, ev) {
  if (seenEvent(`${t.id}:${ev.id}`)) return { duplicate: true };
  const p = t.onlinePayments.find((x) => x.gatewayOrderId === ev.gatewayOrderId); if (!p) return { unknown: true };
  if (ev.kind === "PAID") markPaid(t, p, ev); else if (ev.kind === "FAILED") markFailed(t, p); return { ok: true };
}
async function refundOnline(t, u, p, b) {
  if (!["PAID", "PARTIALLY_REFUNDED"].includes(p.status)) return { error: "Only paid online orders can be refunded." };
  const done = r2(p.refunds.reduce((s, r) => s + r.amount, 0)), left = r2(p.amount - done), amount = num(b.amount, 0.01, left); if (amount === null) return { error: `Enter an amount up to ₹${left}.` }; const reason = str(b.reason, 120); if (reason.length < 3) return { error: "Give a short reason." };
  const g = t.gateway, a = gateways[p.provider], refundId = "rf" + randomToken(8);
  let res; try { res = await a.refund(credsOf(g), { paymentId: p.gatewayPaymentId, gatewayOrderId: p.gatewayOrderId, amountPaise: centsOf(amount), refundId, reason, mode: p.mode }); } catch (e) { return { error: String(e.message || "The gateway refused the refund.") }; }
  p.refunds.push({ id: refundId, amount, reason, gatewayRefundId: res.gatewayRefundId, status: res.status, at: now(), by: u.name }); const total = r2(done + amount); p.status = total >= p.amount - 0.001 ? "REFUNDED" : "PARTIALLY_REFUNDED";
  const o = t.orders.find((x) => x.id === p.orderId); if (o) { o.onlinePaid = r2(Math.max(0, p.amount - total)); o.payment = p.status; }
  log(u.email, "Online refund", `${t.data.profile.name} · ${o?.number ?? ""} · ₹${amount}`); return { payment: p };
}

/* ================= subscription purchases (the PLATFORM's own gateway) ================= */
async function startSubscriptionPayment(t, plan, amount, couponCode, owner) {
  const g = platformGateway, a = gateways[g.provider], c = credsOf(g), receipt = "sub" + randomToken(9);
  const res = await a.createOrder(c, { amountPaise: centsOf(amount), currency: "INR", receipt, mode: g.mode, notes: { plan: plan.id }, customer: { id: "c" + randomToken(5), phone: "9999999999", name: owner }, returnUrl: `${WEBSITE_URL}/buy/return` });
  const sp = { id: uid(), tenantId: t.id, planId: plan.id, amount, coupon: couponCode ?? "", provider: g.provider, mode: g.mode, gatewayOrderId: res.gatewayOrderId, gatewayPaymentId: null, status: "CREATED", createdAt: now() };
  subPayments.push(sp); return { sp, checkout: res.checkout };
}
function activateSubscription(sp, ev = {}) {
  if (sp.status === "PAID") return true; if (ev.amountPaise && ev.amountPaise !== centsOf(sp.amount)) { sp.status = "AMOUNT_MISMATCH"; log("gateway", "Subscription amount mismatch (not activated)", sp.gatewayOrderId); return false; }
  const t = tenants.get(sp.tenantId); if (!t) return false; sp.status = "PAID"; sp.paidAt = now(); sp.gatewayPaymentId = ev.paymentId ?? sp.gatewayPaymentId;
  const plan = plans.find((p) => p.id === sp.planId) ?? planOf(t); t.status = "ACTIVE"; t.planId = plan.id; t.periodEnds = now() + plan.cycleDays * DAY; for (const u of users) if (u.tenantId === t.id && u.role === "OWNER") { u.active = true; u.pendingUntil = 0; }
  const c = coupons.find((x) => x.code === sp.coupon); if (c) c.used++;
  payments.unshift({ id: "pay_" + sp.id.slice(0, 8), restaurant: t.data.profile.name, amount: sp.amount, date: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }), status: "PAID", provider: sp.provider, reference: sp.gatewayPaymentId ?? "" });
  log("gateway", "Subscription paid", `${t.data.profile.name} (${plan.name})`); return true;
}
function applySubEvent(ev) {
  if (seenEvent(`platform:${ev.id}`)) return { duplicate: true }; const sp = subPayments.find((x) => x.gatewayOrderId === ev.gatewayOrderId); if (!sp) return { unknown: true };
  if (ev.kind === "PAID") activateSubscription(sp, ev); else if (ev.kind === "FAILED" && sp.status === "CREATED") sp.status = "FAILED"; return { ok: true };
}

/* ================= http plumbing, cookies, sessions ================= */
const ALLOWED = new Set((process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean));
const DEV_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;
const originOk = (o) => !!o && (ALLOWED.has(o) || (!PROD && DEV_ORIGIN.test(o)));
const SEC = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store", "X-Frame-Options": "DENY", "Cross-Origin-Opener-Policy": "same-origin" };
function baseHeaders(req) { const o = req.headers.origin, h = { ...SEC }; if (originOk(o)) Object.assign(h, { "Access-Control-Allow-Origin": o, "Access-Control-Allow-Credentials": "true", Vary: "Origin", "Access-Control-Allow-Headers": "Content-Type, Idempotency-Key", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Max-Age": "600" }); return h; }
const json = (res, status, obj) => { const h = { ...res._h, "Content-Type": "application/json" }; if (res._cookies?.length) h["Set-Cookie"] = res._cookies; res.writeHead(status, h); res.end(JSON.stringify(obj)); };
const ok = (res, data, status = 200) => json(res, status, { success: true, data });
const fail = (res, status, code, message) => json(res, status, { success: false, error: { code, message, details: [] } });
const readRaw = (req, limit = 3e6) => new Promise((resolve) => { let b = "", over = false; req.on("data", (c) => { b += c; if (b.length > limit) { over = true; req.destroy(); } }); req.on("end", () => resolve(over ? null : b)); req.on("error", () => resolve(null)); });
const parseJson = (raw) => { if (raw === null) return null; try { return raw ? JSON.parse(raw) : {}; } catch { return null; } };
const COOKIE = "fudoo_sid";
const cookiesOf = (req) => Object.fromEntries((req.headers.cookie ?? "").split(";").map((s) => s.trim()).filter(Boolean).map((s) => { const i = s.indexOf("="); return [s.slice(0, i), s.slice(i + 1)]; }));
const cookieHeader = (token, maxAge) => [`${COOKIE}=${token}`, "HttpOnly", "Path=/", "SameSite=Lax", `Max-Age=${maxAge}`, ...(PROD ? ["Secure"] : []), ...(process.env.FUDOO_COOKIE_DOMAIN ? [`Domain=${process.env.FUDOO_COOKIE_DOMAIN}`] : [])].join("; ");
function startSession(res, u) { const token = randomToken(32); sessions.set(sha256(token), { uid: u.id, exp: now() + 12 * HOUR, abs: now() + 7 * DAY }); (res._cookies ??= []).push(cookieHeader(token, 12 * 3600)); }
const endSessionCookie = (res) => (res._cookies ??= []).push(cookieHeader("", 0));
const revokeUser = (id) => { for (const [k, v] of sessions) if (v.uid === id) sessions.delete(k); };
function userOf(req) {
  const tok = cookiesOf(req)[COOKIE]; if (!tok) return null; const k = sha256(tok), s = sessions.get(k); if (!s) return null;
  if (s.exp < now() || s.abs < now()) { sessions.delete(k); return null; } s.exp = Math.min(s.abs, now() + 12 * HOUR); const u = users.find((x) => x.id === s.uid); return u && u.active ? u : null;
}
const clientIp = (req) => req.socket.remoteAddress ?? "?";

/* ---- order views: customer phone numbers are encrypted at rest and masked in every staff view ---- */
const decPhone = (e) => { try { return e ? decrypt(e, "order-phone") : ""; } catch { return ""; } };
const publicOrder = (o) => { const { phoneEnc, ownerKey, waiterId, paymentId, onlinePaid, hidden, ...r } = o; return r; };
const staffOrder = (o) => { const { phoneEnc, ownerKey, ...r } = o; return { ...r, phoneMasked: phoneEnc ? maskPhone(decPhone(phoneEnc)) : "" }; };
const NOTIF_TTL = DAY;
function snapshotFor(c) {
  const t = tenants.get(c.u.tenantId), inScope = (b) => scopeOk(c.u, b) && (!c.branch || c.branch === b), t0 = startOfToday();
  const waiters = users.filter((x) => x.tenantId === t.id && x.role === "WAITER" && x.active && x.branchIds.some(inScope)).map((w) => ({ id: w.id, name: w.name, tables: w.tables, branchIds: w.branchIds, onDuty: !!duty(w).on, since: duty(w).since, load: waiterLoad(t, w) }));
  const sessionsOut = t.tableSessions.filter((s) => s.status === "OPEN" && inScope(s.branchId)).map((s) => { const calc = buildBill(t, sessionOrders(t, s)), bill = t.bills.find((b) => b.sessionId === s.id && b.status === "OPEN"); return { id: s.id, branchId: s.branchId, table: s.table, openedAt: s.openedAt, orders: calc.orderIds.length, total: calc.total, pending: calc.pending.length, billId: bill?.id ?? null, billNumber: bill?.number ?? null }; }).filter((s) => s.orders > 0);
  const stations = [...new Set(t.data.stations.filter((s) => s.active && inScope(s.branchId)).map((s) => s.name))];
  return { orders: t.orders.filter((o) => inScope(o.branchId) && o.status !== "AWAITING_PAYMENT" && !o.hidden).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200).map(staffOrder), requests: t.requests.filter((r) => inScope(r.branchId)), waiters, sessions: sessionsOut,
    notifications: t.notifications.filter((n) => n.userId === c.u.id && !n.ackAt && now() - n.at < NOTIF_TTL).slice(-60), me: { onDuty: !!duty(c.u).on, since: duty(c.u).since, workedMs: worked(t, c.u, t0) },
    tenant: { name: t.data.profile.name, slug: t.slug, status: tstatus(t), stations, autoAssign: t.data.profile.autoAssign }, serverNow: now() };
}
const platformPublic = () => ({ name: platform.name, maintenance: platform.maintenance, maintenanceMessage: platform.maintenanceMessage, supportEmail: platform.supportEmail });

/* ================= real dashboard + report numbers (computed from actual orders and payments) ================= */
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6), countable = (o) => !["CANCELLED", "REJECTED", "AWAITING_PAYMENT"].includes(o.status) && !o.hidden;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], dayLabel = (ts) => { const d = new Date(ts); return `${d.getDate()} ${MON[d.getMonth()]}`; };
function windowFor(range) { const t0 = startOfToday(), days = { today: 1, yesterday: 1, last7: 7, last30: 30 }[range] ?? 1, end = range === "yesterday" ? t0 : t0 + DAY, start = range === "yesterday" ? t0 - DAY : t0 - (days - 1) * DAY; return { start, end, days }; }
function stats(t, u, sel, range) {
  const all = u.role === "OWNER" ? t.data.branches : t.data.branches.filter((b) => u.branchIds.includes(b.id)), chosen = sel === "all" || !sel ? all : all.filter((b) => b.id === sel), ids = new Set(chosen.map((b) => b.id));
  const { start, end, days } = windowFor(range), span = end - start, mine = t.orders.filter((o) => ids.has(o.branchId)), inWin = (a, b) => mine.filter((o) => countable(o) && o.createdAt >= a && o.createdAt < b);
  const cur = inWin(start, end), prev = inWin(start - span, start), sum = (l, f) => l.reduce((s, x) => s + f(x), 0), rev = sum(cur, (o) => o.total), prevRev = sum(prev, (o) => o.total);
  const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 1000) / 10 : undefined), hourly = days === 1, points = [];
  if (hourly) for (const h of HOURS) points.push({ label: String(h), amount: sum(cur.filter((o) => new Date(o.createdAt).getHours() === h), (o) => o.total) }); else for (let i = 0; i < days; i++) { const a = start + i * DAY; points.push({ label: dayLabel(a), amount: sum(cur.filter((o) => o.createdAt >= a && o.createdAt < a + DAY), (o) => o.total) }); }
  const pop = new Map(); cur.forEach((o) => o.items.forEach((i) => pop.set(i.name, (pop.get(i.name) ?? 0) + i.qty)));
  const openS = t.tableSessions.filter((s) => s.status === "OPEN" && ids.has(s.branchId) && sessionOrders(t, s).some(LIVE)), tablesIn = t.data.tables.filter((x) => ids.has(x.branchId)), alerts = [];
  mine.filter((o) => ["PREPARING", "CONFIRMED"].includes(o.status)).forEach((o) => { const mins = Math.floor((now() - (o.acceptedAt ?? o.createdAt)) / 60000), tgt = Math.max(...o.items.map((i) => i.prep)); if (mins > tgt) alerts.push({ severity: "danger", message: `${o.where} order ${o.number} is ${mins} min into a ${tgt} min estimate`, source: "Kitchen" }); });
  t.requests.filter((r) => r.status !== "RESOLVED" && ids.has(r.branchId)).forEach((r) => alerts.push({ severity: "info", message: `${r.type === "BILL" ? "Bill requested" : r.type === "CALL_WAITER" ? "Waiter called" : "Assistance needed"} at Table ${String(r.table).padStart(2, "0")}`, source: "Waiter" }));
  t.data.inventory.filter((i) => ids.has(i.branchId) && i.stock <= i.reorder).forEach((i) => alerts.push({ severity: "warning", message: `${i.name} is below reorder level`, source: "Inventory" }));
  const map = { PENDING_CONFIRMATION: "NEW", CONFIRMED: "PREPARING", PREPARING: "PREPARING", PARTIALLY_READY: "PREPARING", READY: "READY", OUT_FOR_DELIVERY: "READY" }, recent = mine.filter((o) => o.status !== "AWAITING_PAYMENT" && !o.hidden).sort((a, b) => b.createdAt - a.createdAt);
  return {
    empty: recent.length === 0,
    kpis: { revenue: { value: rev, deltaPct: pct(rev, prevRev) }, orders: { value: cur.length, deltaPct: pct(cur.length, prev.length) }, avgOrderValue: { value: cur.length ? Math.round(rev / cur.length) : 0, deltaPct: pct(cur.length ? rev / cur.length : 0, prev.length ? prevRev / prev.length : 0) }, activeTables: { active: new Set(openS.map((s) => `${s.branchId}:${s.table}`)).size, total: tablesIn.length }, pendingOrders: mine.filter((o) => o.status === "PENDING_CONFIRMATION").length },
    sales: { granularity: hourly ? "hour" : "day", points }, peakHours: HOURS.map((h) => ({ label: String(h), orders: cur.filter((o) => new Date(o.createdAt).getHours() === h).length })),
    transactions: recent.slice(0, 5).map((o) => ({ orderNumber: o.number, context: o.where, items: o.items.map((i) => `${i.name} ×${i.qty}`).join(", "), method: o.paymentMethod === "ONLINE" ? "Online" : "Counter", amount: o.total, payment: ["PAID", "REFUNDED", "PARTIALLY_REFUNDED"].includes(o.payment) ? o.payment : "UNPAID" })),
    liveOrders: recent.filter((o) => map[o.status]).slice(0, 4).map((o) => ({ orderNumber: o.number, context: o.where, status: map[o.status], minutesAgo: Math.floor((now() - o.createdAt) / 60000) })),
    popularItems: [...pop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, quantity]) => ({ name, quantity })), alerts: alerts.slice(0, 5),
    byBranch: all.map((b) => { const l = t.orders.filter((x) => x.branchId === b.id && countable(x) && x.createdAt >= start && x.createdAt < end), ts = t.data.tables.filter((x) => x.branchId === b.id); return { id: b.id, name: b.name, revenue: sum(l, (x) => x.total), orders: l.length, avgOrderValue: l.length ? Math.round(sum(l, (x) => x.total) / l.length) : 0, activeTables: new Set(t.tableSessions.filter((s) => s.status === "OPEN" && s.branchId === b.id && sessionOrders(t, s).some(LIVE)).map((s) => s.table)).size, totalTables: ts.length, pending: t.orders.filter((x) => x.branchId === b.id && x.status === "PENDING_CONFIRMATION").length }; }),
  };
}
function reports(t, u, sel, daysIn) {
  const days = [7, 14, 30].includes(Number(daysIn)) ? Number(daysIn) : 7, all = u.role === "OWNER" ? t.data.branches : t.data.branches.filter((b) => u.branchIds.includes(b.id)), ids = new Set((sel === "all" || !sel ? all : all.filter((b) => b.id === sel)).map((b) => b.id));
  const start = startOfToday() - (days - 1) * DAY, end = startOfToday() + DAY, rows = Array.from({ length: days }, (_, i) => ({ date: dayLabel(start + i * DAY), ts: start + i * DAY, orders: 0, gross: 0, discounts: 0, refunds: 0, tax: 0, net: 0, collected: 0 })), at = (ts) => rows[Math.floor((ts - start) / DAY)];
  const orders = t.orders.filter((o) => ids.has(o.branchId) && countable(o) && o.createdAt >= start && o.createdAt < end), dish = new Map(), cat = new Map(), mix = new Map(), prodCat = new Map(t.data.products.map((p) => [p.id, t.data.categories.find((c) => c.id === p.categoryId)?.name ?? "Other"]));
  for (const o of orders) { const r = at(o.createdAt); r.orders++; r.gross += o.subtotal; r.discounts += o.discount; r.tax += o.tax; for (const i of o.items) { const d = dish.get(i.name) ?? { qty: 0, revenue: 0 }; d.qty += i.qty; d.revenue += i.unitPrice * i.qty; dish.set(i.name, d); const c = prodCat.get(i.productId) ?? "Other"; cat.set(c, (cat.get(c) ?? 0) + i.unitPrice * i.qty); } }
  const add = (method, amount) => mix.set(method, r2((mix.get(method) ?? 0) + amount));
  for (const b of t.bills) if (ids.has(b.branchId)) for (const p of b.payments) if (p.method !== "ONLINE" && p.at >= start && p.at < end) { at(p.at).collected += p.amount; add(p.method, p.amount); }
  for (const p of t.onlinePayments) { const o = t.orders.find((x) => x.id === p.orderId); if (!o || !ids.has(o.branchId)) continue; if (p.paidAt && p.paidAt >= start && p.paidAt < end) { at(p.paidAt).collected += p.amount; add("ONLINE", p.amount); } for (const rf of p.refunds) if (rf.at >= start && rf.at < end) { at(rf.at).refunds += rf.amount; at(rf.at).collected -= rf.amount; } }
  for (const r of rows) { r.net = r2(r.gross - r.discounts - r.refunds); r.gross = r2(r.gross); r.collected = r2(r.collected); r.tax = r2(r.tax); }
  const total = (k) => r2(rows.reduce((s, r) => s + r[k], 0)), catTotal = [...cat.values()].reduce((s, v) => s + v, 0);
  return { days, rows: rows.map(({ ts, ...r }) => r), totals: { orders: total("orders"), gross: total("gross"), discounts: total("discounts"), refunds: total("refunds"), tax: total("tax"), net: total("net"), collected: total("collected") },
    topDishes: [...dish.entries()].sort((a, b) => b[1].qty - a[1].qty).slice(0, 8).map(([name, v]) => ({ name, qty: v.qty, revenue: v.revenue })), categoryShare: [...cat.entries()].sort((a, b) => b[1] - a[1]).map(([name, v]) => ({ name, pct: catTotal ? Math.round((v / catTotal) * 100) : 0 })), paymentMix: [...mix.entries()].sort((a, b) => b[1] - a[1]).map(([method, amount]) => ({ method, amount })) };
}
/* ================= admin collections (menu, stations, inventory are PER BRANCH) ================= */
const E = (status, code, message) => ({ error: { status, code, message } });
const usage = (t) => ({ branches: t.data.branches.length, tables: t.data.tables.length, products: t.data.products.length, staff: users.filter((u) => u.tenantId === t.id).length });
const summary = (t) => ({ id: t.id, name: t.data.profile.name, slug: t.slug, status: tstatus(t), planId: t.planId, plan: planOf(t), trialEnds: t.trialEnds, periodEnds: t.periodEnds, usage: usage(t) });
const LABEL = { branches: "branches", tables: "tables", products: "dishes", staff: "staff accounts" };
const atLimit = (t, key, isNew) => { const p = planOf(t); return isNew && usage(t)[key] >= p[key] ? E(403, "PLAN_LIMIT", `Your ${p.name} plan allows ${p[key]} ${LABEL[key]}. Upgrade to add more.`) : null; };
const BRANCH_COLS = ["categories", "products", "stations", "inventory"];
function saveCol(t, u, col, item) {
  const d = t.data, s = tstatus(t), p = planOf(t); if (BLOCK[s]) return E(403, "TENANT_BLOCKED", BLOCK[s]);
  if (!d[col] || !item || typeof item !== "object") return E(404, "NOT_FOUND", "Unknown collection.");
  const id = str(item.id, 64) || uid(), ex = d[col].find((x) => x.id === id), name = str(item.name, 80); let rec, branchId = ex?.branchId ?? item.branchId;
  if (BRANCH_COLS.includes(col)) { const br = branchOf(t, branchId); if (!br || !scopeOk(u, br.id)) return E(403, "FORBIDDEN", "You can’t change another branch’s data."); branchId = br.id; }
  const dupB = (arr) => arr.some((x) => x.id !== id && x.branchId === branchId && x.name.toLowerCase() === name.toLowerCase());
  switch (col) {
    case "branches": { if (u.role !== "OWNER") return E(403, "FORBIDDEN", "Only the owner can manage branches."); if (name.length < 2) return E(422, "INVALID", "Enter the branch name."); if (d.branches.some((x) => x.id !== id && x.name.toLowerCase() === name.toLowerCase())) return E(422, "INVALID", "This branch name exists.");
      const l = atLimit(t, "branches", !ex); if (l) return l; const modes = (item.modes ?? []).filter((m) => ["DINE_IN", "TAKEAWAY"].includes(m)); if (!modes.length) return E(422, "INVALID", "Choose a service mode.");
      rec = { id, name, address: str(item.address, 200), phone: str(item.phone, 30), timezone: str(item.timezone, 40) || "Asia/Kolkata", modes, active: !!item.active };
      if (!ex) d.stations.push({ id: uid(), branchId: id, name: "Main kitchen", active: true }); break; }
    case "tables": { const br = branchOf(t, item.branchId ?? ex?.branchId); if (!br || !scopeOk(u, br.id)) return E(403, "FORBIDDEN", "You can’t manage tables for that branch."); const n = int(item.number, 1, 999); if (n === null) return E(422, "INVALID", "Table number must be 1–999.");
      const number = String(n).padStart(2, "0"); if (d.tables.some((x) => x.id !== id && x.branchId === br.id && x.number === number)) return E(422, "INVALID", `Table ${number} already exists in ${br.name}.`);
      const cap = int(item.capacity, 1, 20); if (cap === null) return E(422, "INVALID", "Seats must be 1–20."); const l = atLimit(t, "tables", !ex);
      if (l) return l; rec = { id, branchId: br.id, number, capacity: cap, qrToken: ex?.qrToken ?? "", qrActive: ex?.qrActive ?? false }; break; }
    case "categories": if (name.length < 2) return E(422, "INVALID", "Enter a category name."); if (dupB(d.categories)) return E(422, "INVALID", "This category exists in this branch."); rec = { id, branchId, name, description: str(item.description, 200), active: !!item.active }; break;
    case "stations": if (name.length < 2) return E(422, "INVALID", "Enter a station name."); if (dupB(d.stations)) return E(422, "INVALID", "This station exists in this branch."); rec = { id, branchId, name, active: !!item.active }; break;
    case "groups": { const opts = (item.options ?? []).map((o) => ({ id: str(o.id, 64) || uid(), name: str(o.name, 60), price: num(o.price, 0, 10000) ?? 0 })).filter((o) => o.name); if (name.length < 2 || !opts.length) return E(422, "INVALID", "Add a name and at least one option.");
      const min = int(item.min, 0, 20), max = int(item.max, 1, 20); if (min === null || max === null || min > max || max > opts.length) return E(422, "INVALID", "Check the minimum and maximum choices."); rec = { id, name, required: !!item.required, min, max, options: opts }; break; }
    case "products": { if (name.length < 2) return E(422, "INVALID", "Enter the dish name."); if (dupB(d.products)) return E(422, "INVALID", "A dish with this name exists in this branch.");
      if (!d.categories.some((c) => c.id === item.categoryId && c.branchId === branchId)) return E(422, "INVALID", "Choose a category from this branch."); const price = num(item.price, 1, 100000), prep = int(item.prep, 1, 120);
      if (price === null) return E(422, "INVALID", "Enter a price above 0."); if (prep === null) return E(422, "INVALID", "Prep time must be 1–120 minutes."); if (!["VEG", "NON_VEG", "EGG"].includes(item.food)) return E(422, "INVALID", "Choose a food type.");
      const img = item.imageUrl ?? ""; if (img && (!IMG.test(img) || img.length > 1.4e6)) return E(422, "INVALID_IMAGE", "Use a PNG, JPEG or WebP image under about 1 MB."); const l = atLimit(t, "products", !ex); if (l) return l;
      const st = d.stations.find((x) => x.id === item.stationId && x.branchId === branchId) ?? d.stations.find((x) => x.branchId === branchId);
      rec = { id, branchId, name, description: str(item.description, 300), categoryId: item.categoryId, price, tax: [0, 5, 12, 18, 28].includes(Number(item.tax)) ? Number(item.tax) : 5, food: item.food, prep, stationId: st?.id, groups: (item.groups ?? []).filter((g) => d.groups.some((x) => x.id === g)), available: !!item.available, active: !!item.active, popular: !!item.popular, imageUrl: img }; break; }
    case "inventory": { if (!p.features.inventory) return E(403, "PLAN_FEATURE", `Inventory isn’t included in the ${p.name} plan. Upgrade to Growth or above.`); const stock = num(item.stock, 0, 1e6), reorder = num(item.reorder, 0, 1e6);
      if (name.length < 2 || !str(item.unit, 10) || stock === null || reorder === null) return E(422, "INVALID", "Check the item details."); if (dupB(d.inventory)) return E(422, "INVALID", "This item exists in this branch."); rec = { id, branchId, name, unit: str(item.unit, 10), stock, reorder }; break; }
    default: return E(404, "NOT_FOUND", "Unknown collection.");
  }
  if (ex) Object.assign(ex, rec); else d[col].push(rec); return { item: ex ?? rec };
}
function copyMenu(t, u, fromId, toId) {
  const d = t.data, fb = branchOf(t, fromId), tb = branchOf(t, toId); if (!fb || !tb || fb.id === tb.id) return E(422, "INVALID", "Choose two different branches."); if (!scopeOk(u, fb.id) || !scopeOk(u, tb.id)) return E(403, "FORBIDDEN", "You can only copy between your own branches.");
  const s = tstatus(t); if (BLOCK[s]) return E(403, "TENANT_BLOCKED", BLOCK[s]);
  const srcP = d.products.filter((p) => p.branchId === fb.id && !d.products.some((x) => x.branchId === tb.id && x.name.toLowerCase() === p.name.toLowerCase())), p = planOf(t);
  if (usage(t).products + srcP.length > p.products) return E(403, "PLAN_LIMIT", `Copying ${srcP.length} dishes would exceed your ${p.name} plan limit of ${p.products}.`);
  const stMap = new Map(), catMap = new Map();
  for (const st of d.stations.filter((x) => x.branchId === fb.id)) { let m = d.stations.find((x) => x.branchId === tb.id && x.name.toLowerCase() === st.name.toLowerCase()); if (!m) { m = { id: uid(), branchId: tb.id, name: st.name, active: st.active }; d.stations.push(m); } stMap.set(st.id, m.id); }
  for (const c of d.categories.filter((x) => x.branchId === fb.id)) { let m = d.categories.find((x) => x.branchId === tb.id && x.name.toLowerCase() === c.name.toLowerCase()); if (!m) { m = { id: uid(), branchId: tb.id, name: c.name, description: c.description, active: c.active }; d.categories.push(m); } catMap.set(c.id, m.id); }
  for (const pr of srcP) d.products.push({ ...pr, id: uid(), branchId: tb.id, categoryId: catMap.get(pr.categoryId), stationId: stMap.get(pr.stationId) ?? d.stations.find((x) => x.branchId === tb.id)?.id });
  return { copied: srcP.length };
}
const tableView = (t, tb) => { const n = Number(tb.number), act = t.orders.filter((o) => o.branchId === tb.branchId && o.table === n && !TERMINAL.includes(o.status)).length, occ = t.tableSessions.some((s) => s.branchId === tb.branchId && s.table === n && s.status === "OPEN" && sessionOrders(t, s).some(LIVE)), bill = t.requests.some((r) => r.branchId === tb.branchId && r.table === n && r.type === "BILL" && r.status !== "RESOLVED"); return { ...tb, activeOrders: act, status: bill ? "BILL_REQUESTED" : occ || act ? "OCCUPIED" : "FREE" }; };
const staffView = (t, x) => ({ id: x.id, name: x.name, email: x.email, role: x.role, branchIds: x.branchIds, tables: x.tables, active: x.active, onDuty: !!duty(x).on, since: duty(x).since, workedMs: worked(t, x, startOfToday()) });
function adminState(t, u) {
  const d = t.data, own = u.role === "OWNER", inS = (b) => scopeOk(u, b);
  return { tenant: summary(t), branches: d.branches.filter((b) => inS(b.id)), tables: d.tables.filter((x) => inS(x.branchId)).map((x) => tableView(t, x)), categories: d.categories.filter((x) => inS(x.branchId)), groups: d.groups, products: d.products.filter((x) => inS(x.branchId)), stations: d.stations.filter((x) => inS(x.branchId)), inventory: d.inventory.filter((x) => inS(x.branchId)), profile: d.profile,
    staff: users.filter((x) => x.tenantId === t.id && (own || (x.role !== "OWNER" && x.branchIds.some((b) => u.branchIds.includes(b))))).map((x) => staffView(t, x)) };
}

/* ================= access guards, staff, recovery, storefront ================= */
const ADMIN = ["OWNER", "BRANCH_MANAGER"], STAFF_ANY = ["OWNER", "BRANCH_MANAGER", "CHEF", "COUNTER", "WAITER"], BILLERS = ["OWNER", "BRANCH_MANAGER", "COUNTER", "WAITER"];
const ORDER_ROLES = { accept: ["OWNER", "BRANCH_MANAGER", "CHEF"], reject: ["OWNER", "BRANCH_MANAGER", "CHEF"], stations: ["OWNER", "BRANCH_MANAGER", "CHEF"], assign: ["OWNER", "BRANCH_MANAGER", "COUNTER", "WAITER"], pickup: ["OWNER", "BRANCH_MANAGER", "COUNTER", "WAITER"], complete: ["OWNER", "BRANCH_MANAGER", "COUNTER", "WAITER"], cancel: ["OWNER", "BRANCH_MANAGER", "COUNTER"] };
const tenantBlocked = (t) => BLOCK[tstatus(t)];
/** Tenant staff guard: signed in, not forced to change password, allowed role. */
function need(req, res, roles) {
  const u = userOf(req); if (!u) { fail(res, 401, "UNAUTHENTICATED", "Please sign in."); return null; }
  if (u.mustChange) { fail(res, 403, "PASSWORD_CHANGE_REQUIRED", "Set a new password to continue."); return null; }
  if (!u.tenantId) { fail(res, 403, "FORBIDDEN", "You don’t have access to this."); return null; }
  if (roles && !roles.includes(u.role)) { fail(res, 403, "FORBIDDEN", "You don’t have access to this."); return null; } return { u, t: tenants.get(u.tenantId) };
}
function needPlatform(req, res) { const u = userOf(req); if (!u) { fail(res, 401, "UNAUTHENTICATED", "Please sign in."); return null; } if (u.mustChange) { fail(res, 403, "PASSWORD_CHANGE_REQUIRED", "Set a new password to continue."); return null; } if (u.role !== "PLATFORM_ADMIN") { fail(res, 403, "FORBIDDEN", "Platform admin access required."); return null; } return u; }
function needAny(req, res) { const u = userOf(req); if (!u) { fail(res, 401, "UNAUTHENTICATED", "Please sign in."); return null; } return u; }
const homeOf = (u) => ({ OWNER: "admin", BRANCH_MANAGER: "admin", CHEF: "kitchen", COUNTER: "counter", WAITER: "waiter", PLATFORM_ADMIN: "platform" })[u.role];
function authPayload(u, t) { return { user: { id: u.id, name: u.name, email: u.email, role: u.role, tenantId: u.tenantId, branchIds: u.branchIds, tables: u.tables, mustChange: !!u.mustChange }, home: homeOf(u), tenant: t ? { ...summary(t), blocked: tenantBlocked(t) ?? null, branches: t.data.branches.filter((b) => scopeOk(u, b.id)).map((b) => ({ id: b.id, name: b.name })) } : null }; }
const tenantRow = (t) => { const p = planOf(t), us = usage(t), o = users.find((x) => x.tenantId === t.id && x.role === "OWNER"); return { id: t.id, name: t.data.profile.name, owner: t.ownerName ?? "", email: o?.email ?? "", city: t.city, planId: t.planId, status: tstatus(t), rawStatus: t.status, branches: us.branches, staff: us.staff, tables: us.tables, joined: new Date(t.createdAt).toISOString().slice(0, 10), trialEnds: t.trialEnds ? new Date(t.trialEnds).toISOString().slice(0, 10) : null, periodEnds: t.periodEnds ? new Date(t.periodEnds).toISOString().slice(0, 10) : null, mrr: tstatus(t) === "ACTIVE" ? p.price : 0 }; };
const ticketView = (x) => ({ id: x.id, restaurant: x.restaurant, subject: x.subject, priority: x.priority, status: x.status, created: new Date(x.createdAt).toISOString().slice(0, 10), messages: x.messages });
const platformState = () => ({ restaurants: [...tenants.values()].filter((t) => t.status !== "PENDING_PAYMENT" || t.createdAt > now() - HOUR).map(tenantRow), plans, coupons, payments: payments.slice(0, 200), audit: audit.slice(0, 200), platform, tickets: tickets.map(ticketView), announcements, gateway: gatewayView(platformGateway, `${PUBLIC_API_URL}/api/webhooks/platform/${platformGateway.webhookKey}`) });
const STAFF_ROLES = ["BRANCH_MANAGER", "CHEF", "COUNTER", "WAITER"];
async function saveStaff(t, u, b) {
  const s = tstatus(t), p = planOf(t); if (BLOCK[s]) return E(403, "TENANT_BLOCKED", BLOCK[s]);
  const ex = b.id ? users.find((x) => x.id === b.id && x.tenantId === t.id) : null, name = str(b.name, 80), email = str(b.email, 120).toLowerCase(), role = ex ? (ex.role === "OWNER" ? "OWNER" : b.role) : b.role;
  if (name.length < 2) return E(422, "INVALID", "Enter the full name."); if (!isEmail(email)) return E(422, "INVALID", "Enter a valid email.");
  if (emailTaken(email, ex?.id)) return E(422, "INVALID", "This email is already used."); if (role !== "OWNER" && !STAFF_ROLES.includes(role)) return E(422, "INVALID", "Choose a role.");
  if (u.role === "BRANCH_MANAGER" && !["CHEF", "COUNTER", "WAITER"].includes(role)) return E(403, "FORBIDDEN", "Branch managers can add chefs, counter staff and waiters.");
  if (ex && u.role === "BRANCH_MANAGER" && !ex.branchIds.some((x) => u.branchIds.includes(x))) return E(403, "FORBIDDEN", "That person isn’t in your branch.");
  if (role === "WAITER" && !p.features.waiterApp) return E(403, "PLAN_FEATURE", `Waiter accounts aren’t included in the ${p.name} plan. Upgrade to Growth or above.`);
  const branchIds = role === "OWNER" ? [] : (b.branchIds ?? []).filter((x) => branchOf(t, x) && scopeOk(u, x)); if (role !== "OWNER" && !branchIds.length) return E(422, "INVALID", "Choose at least one branch.");
  const tables = role === "WAITER" ? [...new Set((b.tables ?? []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 1000))] : [];
  if (!ex) { const l = atLimit(t, "staff", true); if (l) return l; const temp = tempPassword(), rec = { id: uid(), tenantId: t.id, email, passHash: await hashPassword(temp), name, role, branchIds, tables, active: true, mustChange: true, duty: { on: false, since: null } }; users.push(rec); return { user: staffView(t, rec), tempPassword: temp }; }
  Object.assign(ex, { name, email, role, branchIds, tables }); return { user: staffView(t, ex) };
}
/** One-time 6-digit codes: platform admin → restaurant owner, owner/manager → staff. Hashed, 15 minutes, 5 tries, single use. */
function issueResetCode(target, by) { const code = sixDigits(); target.resetCode = { hash: hmac(code + target.id, "reset"), exp: now() + 15 * 60000, attempts: 0, by: by.name }; return code; }
function checkResetCode(user, code) { const rc = user.resetCode; if (!rc || rc.exp < now() || rc.attempts >= 5) return false; if (/^\d{6}$/.test(String(code)) && safeEqual(hmac(String(code) + user.id, "reset"), rc.hash)) return true; rc.attempts++; return false; }
async function setPassword(user, pw) { const pr = passwordProblem(pw); if (pr) return pr; user.passHash = await hashPassword(pw); user.mustChange = false; user.resetCode = undefined; revokeUser(user.id); return ""; }
const keyHash = (user, key) => hmac(`${user.id}:${normalizeKey(key)}`, "rkey");
function rotateRecoveryKey(user) { const key = recoveryKey(); user.recoveryKeyHash = keyHash(user, key); user.recoveryKeyAt = now(); return key; }
const recoveryTickets = new Map();
const ENUMS = { theme: ["cream", "mint", "midnight", "ocean", "terracotta", "custom"], font: ["editorial", "modern", "friendly"], hero: ["cover", "gradient", "minimal"], layout: ["list", "grid", "compact"], imageShape: ["rounded", "square", "circle"], radius: ["soft", "sharp", "pill"], categoryNav: ["pills", "underline"] };
function cleanStorefront(x, prev) {
  const out = { ...prev, social: { ...prev.social } }; for (const k of Object.keys(ENUMS)) if (ENUMS[k].includes(x?.[k])) out[k] = x[k];
  for (const k of ["showPopular", "showImages", "showPrepTime", "showFoodType"]) if (typeof x?.[k] === "boolean") out[k] = x[k];
  for (const k of ["welcome", "banner", "footer"]) if (typeof x?.[k] === "string") out[k] = str(x[k], k === "footer" ? 200 : 160);
  for (const k of ["instagram", "maps", "website"]) if (typeof x?.social?.[k] === "string") { const v = str(x.social[k], 200); if (v && !/^https:\/\/[^\s<>"']+$/.test(v)) return { error: `${k[0].toUpperCase()}${k.slice(1)}: use a full https:// link.` }; out.social[k] = v; }
  return { value: out };
}
function findTable(token) { for (const t of tenants.values()) { const tb = t.data.tables.find((x) => x.qrToken && x.qrToken === token && x.qrActive); if (tb) return { t, table: tb, branch: branchOf(t, tb.branchId) }; } return null; }
function resolveCtx(q) {
  if (q.tableToken || q.token) { const f = findTable(str(q.tableToken ?? q.token, 120)); return f ? { t: f.t, branch: f.branch, table: f.table } : null; }
  const t = tenantBySlug(str(q.slug, 80)); if (!t || t.status === "PENDING_PAYMENT") return null; const branch = branchOf(t, q.branchId ?? q.branch) ?? t.data.branches.find((b) => b.active && b.modes.includes("TAKEAWAY")) ?? t.data.branches[0]; return { t, branch, table: null };
}
const canSee = (o, q) => { if (q.k && o.ownerKey && safeEqual(o.ownerKey, q.k)) return true; if (q.token) { const f = findTable(q.token); return !!f && o.type === "DINE_IN" && f.branch.id === o.branchId && Number(f.table.number) === o.table; } return false; };
const orderOf = (id) => { const t = orderIndex.get(id); const o = t?.orders.find((x) => x.id === id); return o ? { t, o } : null; };
const gatewayReady = (t) => t.gateway.enabled && !!t.gateway.provider && planOf(t).features.onlinePayments && !tenantBlocked(t);

/* ================= router ================= */
const DUMMY_HASH = await hashPassword("not-a-real-password-1");
const webhookUrlOf = (t) => `${PUBLIC_API_URL}/api/webhooks/tenant/${t.gateway.webhookKey}`;

const server = http.createServer(async (req, res) => {
  res._h = baseHeaders(req);
  const url = new URL(req.url, "http://x"), path = url.pathname, m = req.method, sp = url.searchParams; let mt;
  if (m === "OPTIONS") { res.writeHead(204, res._h); return res.end(); }
  try {
    const origin = req.headers.origin;
    if (m === "POST" && !path.startsWith("/api/webhooks/") && cookiesOf(req)[COOKIE] && origin && !originOk(origin)) return fail(res, 403, "BAD_ORIGIN", "Request blocked.");

    /* ================= GET ================= */
    if (m === "GET") {
      if (path === "/api/health") return ok(res, { status: "ok" });
      if (path === "/api/platform") return ok(res, platformPublic());
      if (path === "/api/public/plans") return ok(res, plans.filter((p) => p.active));
      if (path === "/api/public/gateway") return ok(res, { enabled: !!(platformGateway.enabled && platformGateway.provider), provider: platformGateway.enabled ? platformGateway.provider : null });
      if (path === "/api/public/menu") {
        const c = resolveCtx({ token: sp.get("token"), slug: sp.get("slug"), branch: sp.get("branch") }); if (!c) return fail(res, 404, sp.get("token") ? "QR_INVALID" : "NOT_FOUND", sp.get("token") ? "This QR code isn’t valid. Please ask a staff member." : "Restaurant not found.");
        const { t, branch, table } = c, o = openState(t, branch), p = t.data.profile, pl = planOf(t);
        return ok(res, { restaurant: { name: p.name, description: p.description, phone: p.phone, hours: p.hours ?? "", open: o.open, closedReason: o.reason, branch: branch.name, branchId: branch.id, slug: t.slug, brand: p.brand, store: p.store, poweredBy: pl.features.customBranding ? "" : platform.name, takeaway: branch.modes.includes("TAKEAWAY"), dineIn: branch.modes.includes("DINE_IN"), online: gatewayReady(t) }, ...menuOf(t, branch.id), table: table ? Number(table.number) : null });
      }
      if (path === "/api/public/table") {
        const f = findTable(str(sp.get("token"), 120)); if (!f) return fail(res, 404, "QR_INVALID", "This QR code isn’t valid. Please ask a staff member."); const { t, branch, table } = f, n = Number(table.number);
        const s = t.tableSessions.find((x) => x.status === "OPEN" && x.branchId === branch.id && x.table === n), os = s ? sessionOrders(t, s).filter((o) => !o.hidden) : [], calc = buildBill(t, os);
        return ok(res, { table: n, branchId: branch.id, branch: branch.name, sessionId: s?.id ?? null, orders: os.sort((a, b) => b.createdAt - a.createdAt).map(publicOrder),
          requests: t.requests.filter((r) => r.branchId === branch.id && r.table === n && r.status !== "RESOLVED").map(({ id, type, status, assignedName, createdAt }) => ({ id, type, status, assignedName, createdAt })),
          bill: s && calc.orderIds.length ? { subtotal: calc.subtotal, discount: calc.discount, tax: calc.tax, serviceCharge: calc.serviceCharge, serviceChargePct: calc.serviceChargePct, roundOff: calc.roundOff, total: calc.total, pending: calc.pending.length } : null });
      }
      if ((mt = path.match(/^\/api\/public\/orders\/([\w-]+)$/))) { const f = orderOf(mt[1]); return f && canSee(f.o, { k: sp.get("k"), token: sp.get("token") }) ? ok(res, publicOrder(f.o)) : fail(res, 404, "NOT_FOUND", "Order not found."); }
      if ((mt = path.match(/^\/api\/qr\/([\w-]+)$/))) { const f = findTable(mt[1]); return f ? ok(res, { table: Number(f.table.number), branchId: f.branch.id }) : fail(res, 404, "QR_INVALID", "This QR code isn’t valid. Please ask a staff member."); }
      if (path === "/api/auth/me") { const u = needAny(req, res); return u && ok(res, authPayload(u, u.tenantId ? tenants.get(u.tenantId) : null)); }
      if (path === "/api/account/security") { const u = needAny(req, res); return u && ok(res, { role: u.role, hasRecoveryKey: !!u.recoveryKeyHash, recoveryKeyAt: u.recoveryKeyAt ?? null, hasPhone: !!u.phoneHash }); }
      if (path === "/api/snapshot") { const c = need(req, res, STAFF_ANY); return c && ok(res, snapshotFor({ u: c.u, branch: sp.get("branch") || "" })); }
      if (path === "/api/admin/state") { const c = need(req, res, ADMIN); return c && ok(res, adminState(c.t, c.u)); }
      if (path === "/api/admin/stats") { const c = need(req, res, ADMIN); return c && ok(res, stats(c.t, c.u, sp.get("branch") || "all", sp.get("range") || "today")); }
      if (path === "/api/admin/reports") { const c = need(req, res, ADMIN); return c && ok(res, reports(c.t, c.u, sp.get("branch") || "all", sp.get("days"))); }
      if (path === "/api/bills/list") { const c = need(req, res, ["OWNER", "BRANCH_MANAGER", "COUNTER"]); return c && ok(res, c.t.bills.filter((b) => scopeOk(c.u, b.branchId)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 100)); }
      if ((mt = path.match(/^\/api\/bills\/([\w-]+)$/))) { const c = need(req, res, BILLERS); if (!c) return; const b = c.t.bills.find((x) => x.id === mt[1]); return b && scopeOk(c.u, b.branchId) ? ok(res, b) : fail(res, 404, "NOT_FOUND", "Bill not found."); }
      if (path === "/api/admin/customers") {
        const c = need(req, res, ADMIN); if (!c) return; const g = new Map();
        c.t.orders.filter((o) => scopeOk(c.u, o.branchId) && o.customer !== "Guest" && countable(o)).forEach((o) => { const d = decPhone(o.phoneEnc), key = d ? phoneDigits(d) : "n:" + o.customer, r = g.get(key) ?? { id: sha256(key).slice(0, 14), name: o.customer, phoneMasked: d ? maskPhone(d) : "—", orders: 0, spend: 0, last: 0, ref: o.id }; r.orders++; r.spend += o.total; if (o.createdAt >= r.last) { r.last = o.createdAt; r.ref = o.id; } g.set(key, r); });
        return ok(res, [...g.values()].sort((a, b) => b.spend - a.spend));
      }
      if (path === "/api/admin/payments/config") { const c = need(req, res, ["OWNER"]); return c && ok(res, { ...gatewayView(c.t.gateway, webhookUrlOf(c.t)), planAllows: planOf(c.t).features.onlinePayments }); }
      if (path === "/api/admin/payments/list") {
        const c = need(req, res, ADMIN); if (!c) return;
        return ok(res, c.t.onlinePayments.map((p) => ({ p, o: c.t.orders.find((x) => x.id === p.orderId) })).filter(({ p, o }) => o && scopeOk(c.u, o.branchId) && p.status !== "CREATED").sort((a, b) => (b.p.paidAt ?? b.p.createdAt) - (a.p.paidAt ?? a.p.createdAt)).slice(0, 100)
          .map(({ p, o }) => ({ id: p.id, orderNumber: o.number, where: o.where, provider: p.provider, mode: p.mode, amount: p.amount, status: p.status, paidAt: p.paidAt, refunded: r2(p.refunds.reduce((s, r) => s + r.amount, 0)), refunds: p.refunds.map(({ id, amount, reason, status, at, by }) => ({ id, amount, reason, status, at, by })) })));
      }
      if (path === "/api/support/tickets") { const c = need(req, res, ["OWNER"]); return c && ok(res, tickets.filter((x) => x.tenantId === c.t.id).map(ticketView)); }
      if (path === "/api/announcements") { const c = need(req, res, STAFF_ANY); return c && ok(res, announcements.filter((a) => a.published && (a.audience === "ALL" || a.audience === c.t.planId)).map(({ id, title, body }) => ({ id, title, body }))); }
      if (path === "/api/platform/admin/state") { return needPlatform(req, res) ? ok(res, platformState()) : undefined; }
      return fail(res, 404, "NOT_FOUND", "Not found.");
    }
    if (m !== "POST") return fail(res, 405, "METHOD", "Method not allowed.");
    const raw = await readRaw(req); if (raw === null) return fail(res, 400, "BAD_REQUEST", "Invalid or too-large request.");

    /* ================= webhooks (signed by the gateway; no cookies) ================= */
    if ((mt = path.match(/^\/api\/webhooks\/tenant\/([\w-]+)$/))) {
      const t = [...tenants.values()].find((x) => x.gateway.webhookKey === mt[1]); if (!t || !t.gateway.provider) return fail(res, 404, "NOT_FOUND", "Unknown webhook.");
      const v = gateways[t.gateway.provider].verifyWebhook(credsOf(t.gateway), raw, req.headers); if (!v.ok) return fail(res, 400, "BAD_SIGNATURE", "Signature check failed."); applyEvent(t, v.event); return ok(res, {});
    }
    if ((mt = path.match(/^\/api\/webhooks\/platform\/([\w-]+)$/))) {
      if (!platformGateway.provider || platformGateway.webhookKey !== mt[1]) return fail(res, 404, "NOT_FOUND", "Unknown webhook."); const v = gateways[platformGateway.provider].verifyWebhook(credsOf(platformGateway), raw, req.headers);
      if (!v.ok) return fail(res, 400, "BAD_SIGNATURE", "Signature check failed."); applySubEvent(v.event); return ok(res, {});
    }
    const body = parseJson(raw); if (body === null) return fail(res, 400, "BAD_JSON", "Invalid request.");

    /* ================= sign in, sign out, recovery ================= */
    if (path === "/api/auth/login") {
      const email = str(body.email, 120).toLowerCase(), pw = String(body.password ?? "").slice(0, 200);
      if (limited("ip:" + clientIp(req), 60, 15 * 60000) || limited("login:" + email, 10, 15 * 60000)) return fail(res, 429, "TOO_MANY", "Too many attempts. Try again in a few minutes.");
      const u = users.find((x) => x.email === email), good = u ? await verifyPassword(pw, u.passHash) : (await verifyPassword(pw, DUMMY_HASH), false);
      if (!u || !good || !u.active) return fail(res, 401, "BAD_LOGIN", "Wrong email or password."); startSession(res, u); return ok(res, authPayload(u, u.tenantId ? tenants.get(u.tenantId) : null));
    }
    if (path === "/api/auth/logout") { const tok = cookiesOf(req)[COOKIE]; if (tok) sessions.delete(sha256(tok)); endSessionCookie(res); return ok(res, {}); }
    if (path.startsWith("/api/auth/recover/")) {
      const email = str(body.email, 120).toLowerCase(), tooMany = () => fail(res, 429, "TOO_MANY", "Too many attempts. Try again in a few minutes."), ipKey = "rec:" + clientIp(req);
      if (limited(ipKey, 40, 15 * 60000)) return tooMany();
      if (path === "/api/auth/recover/code") { // 1) one-time 6-digit code from the platform admin (owners) or the restaurant owner/manager (staff)
        if (limited("rcode:" + email, 8, 15 * 60000)) return tooMany(); const u = users.find((x) => x.email === email);
        if (!u || !checkResetCode(u, body.code)) return fail(res, 400, "BAD_CODE", "That code isn’t valid or has expired."); const prob = await setPassword(u, String(body.password ?? "")); if (prob) return fail(res, 422, "WEAK_PASSWORD", prob);
        log(u.email, "Password reset with a one-time code", u.role); return ok(res, {});
      }
      if (path === "/api/auth/recover/phone/start") { // 2) confirm the registered mobile number (owners)
        if (limited("rphone:" + email, 8, 15 * 60000)) return tooMany(); const u = users.find((x) => x.email === email && x.role === "OWNER" && x.active), ticket = randomToken(16);
        recoveryTickets.set(ticket, { uid: u?.id ?? null, exp: now() + 10 * 60000, attempts: 0, stage: "phone" }); return ok(res, { ticket });
      }
      if (path === "/api/auth/recover/phone/verify") {
        const rec = recoveryTickets.get(String(body.ticket)); if (!rec || rec.exp < now() || rec.stage !== "phone") return fail(res, 400, "BAD_TICKET", "This step expired. Start again."); if (rec.attempts >= 5) return tooMany();
        const u = rec.uid ? users.find((x) => x.id === rec.uid) : null, match = !!u?.phoneHash && safeEqual(hmac(phoneDigits(body.phone), "phone"), u.phoneHash);
        if (!match) { rec.attempts++; return fail(res, 400, "PHONE_MISMATCH", "That number doesn’t match our records."); } rec.stage = "verified"; rec.exp = now() + 10 * 60000; return ok(res, { verified: true });
      }
      if (path === "/api/auth/recover/reset") {
        const rec = recoveryTickets.get(String(body.ticket)); if (!rec || rec.exp < now() || rec.stage !== "verified") return fail(res, 400, "BAD_TICKET", "This step expired. Start again."); const u = users.find((x) => x.id === rec.uid); if (!u) return fail(res, 400, "BAD_TICKET", "This step expired. Start again.");
        const prob = await setPassword(u, String(body.password ?? "")); if (prob) return fail(res, 422, "WEAK_PASSWORD", prob); recoveryTickets.delete(String(body.ticket)); log(u.email, "Password reset by mobile-number check", u.role); return ok(res, {});
      }
      if (path === "/api/auth/recover/key") { // 3) saved 16-character recovery key (owners); it rotates after use
        if (limited("rkey:" + email, 6, 15 * 60000)) return tooMany(); const u = users.find((x) => x.email === email && x.role === "OWNER" && x.active);
        if (!u || !u.recoveryKeyHash || !safeEqual(keyHash(u, body.key), u.recoveryKeyHash)) return fail(res, 400, "BAD_KEY", "That recovery key isn’t valid."); const prob = await setPassword(u, String(body.password ?? "")); if (prob) return fail(res, 422, "WEAK_PASSWORD", prob);
        const newKey = rotateRecoveryKey(u); log(u.email, "Password reset with the recovery key", "key rotated"); return ok(res, { newKey });
      }
      return fail(res, 404, "NOT_FOUND", "Not found.");
    }
    if (path === "/api/account/password") {
      const u = needAny(req, res); if (!u) return; if (limited("chpw:" + u.id, 8, 15 * 60000)) return fail(res, 429, "TOO_MANY", "Too many attempts."); if (!(await verifyPassword(String(body.current ?? ""), u.passHash))) return fail(res, 400, "BAD_PASSWORD", "Your current password isn’t right.");
      if (String(body.next) === String(body.current)) return fail(res, 422, "WEAK_PASSWORD", "Choose a different password."); const prob = await setPassword(u, String(body.next ?? "")); if (prob) return fail(res, 422, "WEAK_PASSWORD", prob); startSession(res, u); log(u.email, "Password changed", u.role); return ok(res, {});
    }
    if (path === "/api/account/recovery-key" || path === "/api/account/phone") {
      const u = needAny(req, res); if (!u) return; if (u.role !== "OWNER") return fail(res, 403, "FORBIDDEN", "Only the restaurant owner can do this."); if (limited("acct:" + u.id, 8, 15 * 60000)) return fail(res, 429, "TOO_MANY", "Too many attempts."); if (!(await verifyPassword(String(body.password ?? ""), u.passHash))) return fail(res, 400, "BAD_PASSWORD", "Your password isn’t right.");
      if (path === "/api/account/phone") { const d = phoneDigits(body.phone); if (d.length < 10) return fail(res, 422, "INVALID", "Enter a valid 10-digit mobile number."); u.phoneHash = hmac(d, "phone"); log(u.email, "Recovery mobile number updated", ""); return ok(res, {}); }
      const key = rotateRecoveryKey(u); log(u.email, "Recovery key generated", ""); return ok(res, { key });
    }

    /* ================= public: purchase, quote, ordering ================= */
    if (path === "/api/public/coupon") { const p = plans.find((x) => x.id === body.planId && x.active); if (!p) return fail(res, 422, "INVALID", "Choose a plan."); const r = couponCheck(body.code, p.id); if (r.error) return fail(res, 422, "COUPON", r.error); const d = discountFor(r.coupon, p.price); return ok(res, { code: r.coupon.code, discount: d, final: p.price - d }); }
    if (path === "/api/public/signup") {
      if (limited("signup:" + clientIp(req), 12, HOUR)) return fail(res, 429, "TOO_MANY", "Too many sign-ups from this device. Try again later.");
      const p = plans.find((x) => x.id === body.planId && x.active); if (!p) return fail(res, 422, "INVALID", "Choose a plan."); const buy = body.mode === "BUY"; let cp, disc = 0;
      if (buy && body.coupon) { const r = couponCheck(body.coupon, p.id); if (r.error) return fail(res, 422, "COUPON", r.error); cp = r.coupon; disc = discountFor(cp, p.price); } const amount = buy ? p.price - disc : 0, needsPay = buy && amount > 0;
      if (needsPay && !(platformGateway.enabled && platformGateway.provider)) return fail(res, 422, "PAYMENTS_OFF", "Online purchase isn’t available yet. Start a free trial instead.");
      const r = await createTenant({ name: body.name, ownerName: body.ownerName, email: body.email, phone: body.phone, city: body.city, planId: p.id, mode: buy ? "BUY" : "TRIAL", password: String(body.password ?? ""), status: needsPay ? "PENDING_PAYMENT" : undefined }); if (r.error) return fail(res, 422, "INVALID", r.error);
      const owner = users.find((u) => u.tenantId === r.tenant.id && u.role === "OWNER");
      if (!needsPay) { if (cp) cp.used++; log("website", buy ? "Subscription started (free after coupon)" : "Trial started", `${r.tenant.name} (${p.name})`); startSession(res, owner); return ok(res, { paid: true, tenant: summary(r.tenant), home: "admin" }, 201); }
      try { const { sp: sub, checkout } = await startSubscriptionPayment(r.tenant, p, amount, cp?.code, r.tenant.ownerName); return ok(res, { paid: false, paymentId: sub.id, provider: sub.provider, amount, checkout }, 201); }
      catch { removeTenant(r.tenant.id); return fail(res, 502, "GATEWAY", "We couldn’t start the payment. Please try again."); }
    }
    if (path === "/api/public/checkout/verify") {
      const s2 = subPayments.find((x) => x.id === body.paymentId); if (!s2) return fail(res, 404, "NOT_FOUND", "Payment not found."); if (s2.status === "PAID") return ok(res, { paid: true });
      const a = gateways[s2.provider], c = credsOf(platformGateway); if (!a.verifyClient(c, { gatewayOrderId: s2.gatewayOrderId, payload: body.payload })) return fail(res, 400, "BAD_SIGNATURE", "We couldn’t verify this payment.");
      try { const st = await a.fetchStatus(c, { gatewayOrderId: s2.gatewayOrderId, mode: s2.mode }); if (st.status === "PAID") activateSubscription(s2, { paymentId: st.paymentId, amountPaise: st.amountPaise }); else if (st.status === "FAILED") s2.status = "FAILED"; } catch { /* the webhook may still confirm it */ }
      return ok(res, { paid: s2.status === "PAID", status: s2.status });
    }
    if (path === "/api/public/checkout/simulator") { if (PROD || platformGateway.provider !== "simulator") return fail(res, 404, "NOT_FOUND", "Not found."); const s2 = subPayments.find((x) => x.id === body.paymentId); if (!s2) return fail(res, 404, "NOT_FOUND", "Payment not found."); const ev = simulator.signedEvent(s2.gatewayOrderId, body.outcome === "FAIL" ? "FAIL" : "SUCCESS"), v = simulator.verifyWebhook({}, ev.raw, ev.headers); applySubEvent(v.event); return ok(res, { paid: s2.status === "PAID" }); }
    if (path === "/api/orders/quote" || path === "/api/public/quote") { const c = resolveCtx(body); if (!c) return fail(res, 404, "NOT_FOUND", "Restaurant not found."); const pr = price(c.t, c.branch.id, body); return pr.error ? fail(res, 422, "INVALID_CART", pr.error) : ok(res, { subtotal: pr.subtotal, discount: pr.discount, tax: pr.tax, total: pr.total, coupon: pr.coupon }); }
    if (path === "/api/orders") {
      const key = req.headers["idempotency-key"]; if (key && IDEM.has("o:" + key)) { const f = orderOf(IDEM.get("o:" + key)); if (f) return ok(res, { ...publicOrder(f.o), ownerKey: f.o.ownerKey }); }
      if (limited("order:" + clientIp(req), 60, 10 * 60000)) return fail(res, 429, "TOO_MANY", "Too many orders from this device. Please ask staff.");
      const type = body.type; if (!["DINE_IN", "TAKEAWAY"].includes(type)) return fail(res, 422, "TYPE_INVALID", "Choose dine-in or takeaway.");
      const c = resolveCtx(type === "DINE_IN" ? { tableToken: body.tableToken } : { slug: body.slug, branchId: body.branchId }); if (!c) return fail(res, type === "DINE_IN" ? 422 : 404, type === "DINE_IN" ? "QR_INVALID" : "NOT_FOUND", type === "DINE_IN" ? "Scan the table QR code again." : "Restaurant not found.");
      const { t, branch, table } = c; if (!branch.modes.includes(type)) return fail(res, 422, "MODE", `${type === "DINE_IN" ? "Dine-in" : "Takeaway"} isn’t available at this branch.`);
      const os = openState(t, branch); if (!os.open) return fail(res, 422, "CLOSED", os.reason);
      const online = body.paymentMethod === "ONLINE"; if (!online && body.paymentMethod !== "PAY_AT_COUNTER") return fail(res, 422, "PAYMENT_UNSUPPORTED", "Choose how you’d like to pay.");
      if (online && !gatewayReady(t)) return fail(res, 422, "ONLINE_UNAVAILABLE", "Online payment isn’t available at this restaurant. Please pay at the counter.");
      let customer = str(body.name, 60) || "Guest"; const phone = phoneDigits(body.phone);
      if (type === "TAKEAWAY" || online) { if (type === "TAKEAWAY" && !str(body.name, 60)) return fail(res, 422, "NAME_REQUIRED", "Enter your name for pickup."); if (phone.length < 10) return fail(res, 422, "PHONE_INVALID", "Enter a valid 10-digit phone number."); }
      const pr = price(t, branch.id, body); if (pr.error) return fail(res, 422, "INVALID_CART", pr.error);
      t.seq++; const auto = t.data.profile.autoAccept, tn = table ? Number(table.number) : undefined, s = table ? openSession(t, branch.id, tn) : null;
      const o = newOrder(t, { id: uid(), number: "#" + t.seq, branchId: branch.id, sessionId: s?.id, type, table: tn, where: table ? `Table ${table.number}` : `Pickup ${100 + (t.seq % 900)}`, customer, phoneEnc: phone ? encrypt(phone, "order-phone") : "", items: pr.items, subtotal: pr.subtotal, discount: pr.discount, tax: pr.tax, total: pr.total, payment: online ? "PENDING" : "UNPAID", paymentMethod: online ? "ONLINE" : "PAY_AT_COUNTER", status: online ? "AWAITING_PAYMENT" : auto ? "CONFIRMED" : "PENDING_CONFIRMATION", createdAt: now(), acceptedAt: auto && !online ? now() : undefined, ownerKey: randomBytes(12).toString("hex") });
      if (key) IDEM.set("o:" + key, o.id);
      if (!online) { notify(t, recipients(t, branch.id, ["CHEF", "BRANCH_MANAGER"]), { kind: "ORDER_NEW", title: `New order ${o.number}`, body: `${o.where} · ${o.items.reduce((n, i) => n + i.qty, 0)} items${auto ? " · auto-accepted, start cooking" : ""}`, orderId: o.id, auto }); return ok(res, { ...publicOrder(o), ownerKey: o.ownerKey }, 201); }
      try { const { p, checkout } = await startOnlinePayment(t, o, phone); return ok(res, { ...publicOrder(o), ownerKey: o.ownerKey, payment: { id: p.id, provider: p.provider, checkout } }, 201); }
      catch { setStatus(o, "CANCELLED", "Payment could not be started"); o.reason = "Payment could not be started"; o.hidden = true; return fail(res, 502, "GATEWAY", "We couldn’t start the online payment. Please try again or pay at the counter."); }
    }
    if (path === "/api/payments/verify") {
      const f = orderOf(String(body.orderId)); if (!f || !canSee(f.o, { k: body.k, token: body.token })) return fail(res, 404, "NOT_FOUND", "Order not found."); const { t, o } = f, p = t.onlinePayments.find((x) => x.id === o.paymentId); if (!p) return fail(res, 404, "NOT_FOUND", "No online payment for this order.");
      if (p.status === "CREATED") { const a = gateways[p.provider], c = credsOf(t.gateway); if (!a.verifyClient(c, { gatewayOrderId: p.gatewayOrderId, payload: body.payload })) return fail(res, 400, "BAD_SIGNATURE", "We couldn’t verify this payment.");
        try { const st = await a.fetchStatus(c, { gatewayOrderId: p.gatewayOrderId, mode: p.mode }); if (st.status === "PAID") markPaid(t, p, { paymentId: st.paymentId, amountPaise: st.amountPaise }); else if (st.status === "FAILED") markFailed(t, p); } catch { /* stay pending: the webhook may still confirm */ } }
      return ok(res, { order: publicOrder(o), status: p.status });
    }
    if (path === "/api/payments/simulator/complete") {
      const f = orderOf(String(body.orderId)); if (PROD || !f || !canSee(f.o, { k: body.k, token: body.token })) return fail(res, 404, "NOT_FOUND", "Not found."); const { t, o } = f, p = t.onlinePayments.find((x) => x.id === o.paymentId); if (!p || p.provider !== "simulator") return fail(res, 404, "NOT_FOUND", "Not found.");
      const ev = simulator.signedEvent(p.gatewayOrderId, body.outcome === "FAIL" ? "FAIL" : "SUCCESS"), v = simulator.verifyWebhook({}, ev.raw, ev.headers); applyEvent(t, v.event); return ok(res, { order: publicOrder(o), status: p.status });
    }
    if ((mt = path.match(/^\/api\/tables\/([\w-]+)\/requests$/))) {
      const f = findTable(mt[1]); if (!f) return fail(res, 404, "QR_INVALID", "Invalid table."); if (!["CALL_WAITER", "BILL", "ASSIST"].includes(body.type)) return fail(res, 422, "TYPE_INVALID", "Invalid request.");
      const n = Number(f.table.number), dup = f.t.requests.find((r) => r.branchId === f.branch.id && r.table === n && r.type === body.type && r.status !== "RESOLVED"); if (dup) return ok(res, { duplicate: true, id: dup.id, assignedName: dup.assignedName });
      const r = createRequest(f.t, f.branch, n, body.type); return ok(res, { sent: true, id: r.id, assignedName: r.assignedName }, 201);
    }
    if ((mt = path.match(/^\/api\/public\/orders\/([\w-]+)\/cancel$/))) { const f = orderOf(mt[1]); if (!f || !canSee(f.o, { k: body.k, token: body.token })) return fail(res, 404, "NOT_FOUND", "Order not found."); const { t, o } = f; if (!["PENDING_CONFIRMATION", "AWAITING_PAYMENT"].includes(o.status)) return fail(res, 409, "INVALID_TRANSITION", "This order is already being handled. Please ask staff."); if (o.paymentId && o.payment === "PAID") return fail(res, 409, "PAID", "This order is paid. Ask staff to cancel and refund it."); setStatus(o, "CANCELLED", "Cancelled by customer"); o.reason = "Cancelled by customer"; clearOrderNotifs(t, o); return ok(res, publicOrder(o)); }

    /* ================= staff: duty, alerts, requests, settings ================= */
    if (path === "/api/duty") { const c = need(req, res, ["WAITER", "CHEF", "COUNTER", "BRANCH_MANAGER"]); if (!c) return; const blocked = tenantBlocked(c.t); if (blocked) return fail(res, 403, "TENANT_BLOCKED", blocked); setDuty(c.t, c.u, !!body.on); return ok(res, { onDuty: duty(c.u).on, since: duty(c.u).since, workedMs: worked(c.t, c.u, startOfToday()) }); }
    if (path === "/api/notifications/ack") { const c = need(req, res, STAFF_ANY); if (!c) return; const ids = new Set(body.ids ?? []); for (const n of c.t.notifications) if (n.userId === c.u.id && !n.ackAt && (body.all || ids.has(n.id))) n.ackAt = now(); return ok(res, {}); }
    if (path === "/api/settings/auto-assign") { const c = need(req, res, ["OWNER", "BRANCH_MANAGER", "COUNTER"]); if (!c) return; c.t.data.profile.autoAssign = !!body.on; log(c.u.email, `Auto-assign ${body.on ? "on" : "off"}`, c.t.data.profile.name); return ok(res, { autoAssign: c.t.data.profile.autoAssign }); }
    if ((mt = path.match(/^\/api\/requests\/([\w-]+)\/(ack|assign|resolve)$/))) {
      const c = need(req, res, STAFF_ANY); if (!c) return; const r = c.t.requests.find((x) => x.id === mt[1]); if (!r || !scopeOk(c.u, r.branchId)) return fail(res, 404, "NOT_FOUND", "Request not found.");
      const clear = () => { for (const n of c.t.notifications) if (n.requestId === r.id && !n.ackAt && n.userId === c.u.id) n.ackAt = now(); };
      if (mt[2] === "ack") { if (r.status === "OPEN") { r.status = "ACKNOWLEDGED"; r.ackAt = now(); if (!r.assignedTo && c.u.role === "WAITER") { r.assignedTo = c.u.id; r.assignedName = c.u.name; } } clear(); return ok(res, r); }
      if (mt[2] === "resolve") { r.status = "RESOLVED"; r.resolvedAt = now(); for (const n of c.t.notifications) if (n.requestId === r.id && !n.ackAt) n.ackAt = now(); return ok(res, r); }
      if (!["OWNER", "BRANCH_MANAGER", "COUNTER"].includes(c.u.role)) return fail(res, 403, "FORBIDDEN", "You can’t reassign requests."); const w = users.find((x) => x.id === body.userId && x.tenantId === c.t.id && x.role === "WAITER" && duty(x).on && x.branchIds.includes(r.branchId)); if (!w) return fail(res, 422, "INVALID", "Choose a waiter who is on duty."); reassignRequest(c.t, r, w); return ok(res, r);
    }

    /* ================= staff: order actions ================= */
    if ((mt = path.match(/^\/api\/orders\/([\w-]+)\/reveal-phone$/))) { const c = need(req, res, ["OWNER", "BRANCH_MANAGER", "COUNTER"]); if (!c) return; if (limited("reveal:" + c.u.id, 60, HOUR)) return fail(res, 429, "TOO_MANY", "Too many look-ups."); const o = c.t.orders.find((x) => x.id === mt[1]); if (!o || !scopeOk(c.u, o.branchId) || !o.phoneEnc) return fail(res, 404, "NOT_FOUND", "No phone number on file."); log(c.u.email, "Customer phone revealed", o.number); return ok(res, { phone: decPhone(o.phoneEnc) }); }
    if ((mt = path.match(/^\/api\/orders\/([\w-]+)\/(accept|reject|cancel|stations|assign|pickup|complete)(?:\/([^/]+))?$/))) {
      const c = need(req, res, ORDER_ROLES[mt[2]]); if (!c) return; const o = c.t.orders.find((x) => x.id === mt[1]); if (!o || !scopeOk(c.u, o.branchId) || o.status === "AWAITING_PAYMENT") return fail(res, 404, "NOT_FOUND", "Order not found.");
      const blocked = tenantBlocked(c.t); if (blocked) return fail(res, 403, "TENANT_BLOCKED", blocked); const bad = (msg = "That action isn’t allowed for this order right now.") => fail(res, 409, "INVALID_TRANSITION", msg);
      switch (mt[2]) {
        case "accept": if (o.status !== "PENDING_CONFIRMATION") return bad(); setStatus(o, "CONFIRMED"); o.acceptedAt = now(); break;
        case "reject": { if (o.status !== "PENDING_CONFIRMATION") return bad(); const r = str(body.reason, 120); if (r.length < 3) return fail(res, 422, "REASON_REQUIRED", "Give a short reason."); if (o.payment === "PAID") return fail(res, 409, "PAID", "This order is paid online. Cancel it and refund it from Payments."); setStatus(o, "REJECTED", r); o.reason = r; clearOrderNotifs(c.t, o); break; }
        case "cancel": { if (!["PENDING_CONFIRMATION", ...IN_KITCHEN, "READY"].includes(o.status)) return bad(); const r = str(body.reason, 120); if (r.length < 3) return fail(res, 422, "REASON_REQUIRED", "Give a short reason."); setStatus(o, "CANCELLED", r); o.reason = r; clearOrderNotifs(c.t, o); break; }
        case "stations": { const st = decodeURIComponent(mt[3] ?? ""), next = body.status; if (!IN_KITCHEN.includes(o.status) || !["PREPARING", "READY"].includes(next)) return bad(); const items = o.items.filter((i) => i.station === st); if (!items.length) return bad("No items for this station.");
          for (const i of items) { if (i.status === "READY") continue; if (next === "PREPARING" && i.status !== "PENDING") continue; i.status = next; } if (o.status === "CONFIRMED") setStatus(o, "PREPARING"); for (const n of c.t.notifications) if (n.orderId === o.id && n.kind === "ORDER_NEW" && !n.ackAt) n.ackAt = now(); recompute(c.t, o); break; }
        case "assign": { if (o.status !== "READY") return bad(); let w;
          if (c.u.role === "WAITER") { if (!duty(c.u).on) return fail(res, 409, "OFF_DUTY", "Start your shift first."); w = c.u; } else { w = users.find((x) => x.tenantId === c.t.id && x.role === "WAITER" && x.active && x.name === str(body.waiter, 60) && x.branchIds.includes(o.branchId)); if (!w) return fail(res, 422, "WAITER_REQUIRED", "Choose a waiter."); if (!duty(w).on) return fail(res, 409, "OFF_DUTY", `${w.name} isn’t on duty.`); }
          assignTo(c.t, o, w); if (c.u.role === "WAITER") { o.pickedUpAt = now(); clearOrderNotifs(c.t, o, ["ASSIGNED"]); } for (const n of c.t.notifications) if (n.orderId === o.id && n.kind === "READY" && !n.ackAt) n.ackAt = now(); break; }
        case "pickup": { if (o.status !== "OUT_FOR_DELIVERY") return bad(); if (c.u.role === "WAITER" && o.waiterId !== c.u.id) return fail(res, 403, "FORBIDDEN", "This delivery is assigned to another waiter."); o.pickedUpAt = now(); for (const n of c.t.notifications) if (n.orderId === o.id && n.kind === "ASSIGNED" && !n.ackAt) n.ackAt = now(); break; }
        case "complete": if (!["READY", "OUT_FOR_DELIVERY"].includes(o.status)) return bad(); if (c.u.role === "WAITER" && o.waiterId !== c.u.id) return fail(res, 403, "FORBIDDEN", "This delivery is assigned to another waiter."); o.items.forEach((i) => (i.status = "DELIVERED")); setStatus(o, "COMPLETED"); o.completedAt = now(); for (const n of c.t.notifications) if (n.orderId === o.id && !n.ackAt) n.ackAt = now(); break;
      }
      return ok(res, staffOrder(o));
    }

    /* ================= billing + refunds ================= */
    if (path === "/api/bills/generate") { const c = need(req, res, BILLERS); if (!c) return; const blocked = tenantBlocked(c.t); if (blocked) return fail(res, 403, "TENANT_BLOCKED", blocked); const r = generateBill(c.t, c.u, body); return r.error ? fail(res, 422, "BILL", r.error) : ok(res, r.bill); }
    if ((mt = path.match(/^\/api\/bills\/([\w-]+)\/pay$/))) {
      const c = need(req, res, BILLERS); if (!c) return; const b = c.t.bills.find((x) => x.id === mt[1]); if (!b || !scopeOk(c.u, b.branchId)) return fail(res, 404, "NOT_FOUND", "Bill not found.");
      const key = req.headers["idempotency-key"]; if (key && IDEM.has("p:" + key)) return ok(res, b); const r = payBill(c.t, c.u, b, body); if (r.error) return fail(res, 422, "BILL", r.error); if (key) IDEM.set("p:" + key, b.id); return ok(res, r.bill);
    }
    if ((mt = path.match(/^\/api\/payments\/([\w-]+)\/refund$/))) {
      const c = need(req, res, ADMIN); if (!c) return; const p = c.t.onlinePayments.find((x) => x.id === mt[1]), o = p && c.t.orders.find((x) => x.id === p.orderId); if (!p || !o || !scopeOk(c.u, o.branchId)) return fail(res, 404, "NOT_FOUND", "Payment not found.");
      if (limited("refund:" + c.u.id, 30, HOUR)) return fail(res, 429, "TOO_MANY", "Too many refunds. Try again later."); const key = req.headers["idempotency-key"]; if (key && IDEM.has("r:" + key)) return ok(res, { status: p.status, refunded: r2(p.refunds.reduce((s, x) => s + x.amount, 0)) });
      const r = await refundOnline(c.t, c.u, p, body); if (r.error) return fail(res, 422, "REFUND", r.error); if (key) IDEM.set("r:" + key, p.id); return ok(res, { status: p.status, refunded: r2(p.refunds.reduce((s, x) => s + x.amount, 0)) });
    }

    /* ================= restaurant admin ================= */
    if ((mt = path.match(/^\/api\/admin\/(branches|tables|categories|groups|products|stations|inventory)\/save$/))) { const c = need(req, res, ADMIN); if (!c) return; const r = saveCol(c.t, c.u, mt[1], body.item); if (r.error) return fail(res, r.error.status, r.error.code, r.error.message); log(c.u.email, `Saved ${mt[1]}`, c.t.data.profile.name); return ok(res, r.item); }
    if (path === "/api/admin/menu/copy") { const c = need(req, res, ADMIN); if (!c) return; const r = copyMenu(c.t, c.u, body.from, body.to); if (r.error) return fail(res, r.error.status, r.error.code, r.error.message); log(c.u.email, "Menu copied", `${body.from} → ${body.to}`); return ok(res, r); }
    if (path === "/api/admin/categories/move") { const c = need(req, res, ADMIN); if (!c) return; const a = c.t.data.categories, cat = a.find((x) => x.id === body.id); if (!cat || !scopeOk(c.u, cat.branchId)) return fail(res, 404, "NOT_FOUND", "Not found."); const sib = a.filter((x) => x.branchId === cat.branchId), i = sib.indexOf(cat), j = i + (body.dir === -1 ? -1 : 1); if (j < 0 || j >= sib.length) return ok(res, {}); const ai = a.indexOf(cat), aj = a.indexOf(sib[j]); [a[ai], a[aj]] = [a[aj], a[ai]]; return ok(res, {}); }
    if (path === "/api/admin/tables/qr") {
      const c = need(req, res, ADMIN); if (!c) return; const tb = c.t.data.tables.find((x) => x.id === body.id); if (!tb || !scopeOk(c.u, tb.branchId)) return fail(res, 404, "NOT_FOUND", "Table not found."); const blocked = tenantBlocked(c.t); if (blocked) return fail(res, 403, "TENANT_BLOCKED", blocked);
      if (body.action === "generate" || body.action === "regenerate") { tb.qrToken = `${c.t.slug}-${randomBytes(12).toString("hex")}`; tb.qrActive = true; } else if (body.action === "revoke") tb.qrActive = false; else return fail(res, 422, "INVALID", "Unknown action."); return ok(res, tableView(c.t, tb));
    }
    if (path === "/api/admin/staff/save") { const c = need(req, res, ADMIN); if (!c) return; const r = await saveStaff(c.t, c.u, body); if (r.error) return fail(res, r.error.status, r.error.code, r.error.message); log(c.u.email, "Saved staff", r.user.name); return ok(res, r); }
    if (path === "/api/admin/staff/toggle") { const c = need(req, res, ADMIN); if (!c) return; const x = users.find((u) => u.id === body.id && u.tenantId === c.t.id); if (!x || x.role === "OWNER" || (c.u.role !== "OWNER" && !x.branchIds.some((b) => c.u.branchIds.includes(b)))) return fail(res, 404, "NOT_FOUND", "Staff member not found."); x.active = !!body.active; if (!x.active) { setDuty(c.t, x, false); revokeUser(x.id); } return ok(res, staffView(c.t, x)); }
    if (path === "/api/admin/staff/duty") { const c = need(req, res, ADMIN); if (!c) return; const x = users.find((u) => u.id === body.id && u.tenantId === c.t.id && u.role !== "OWNER" && (c.u.role === "OWNER" || u.branchIds.some((b) => c.u.branchIds.includes(b)))); if (!x) return fail(res, 404, "NOT_FOUND", "Staff member not found."); setDuty(c.t, x, !!body.on); return ok(res, staffView(c.t, x)); }
    if (path === "/api/admin/staff/reset-code") {
      const c = need(req, res, ADMIN); if (!c) return; const x = users.find((u) => u.id === body.id && u.tenantId === c.t.id && u.role !== "OWNER" && (c.u.role === "OWNER" || u.branchIds.some((b) => c.u.branchIds.includes(b)))); if (!x) return fail(res, 404, "NOT_FOUND", "Staff member not found.");
      if (limited("rcissue:" + c.u.id, 30, HOUR)) return fail(res, 429, "TOO_MANY", "Too many codes issued. Try again later."); const code = issueResetCode(x, c.u); log(c.u.email, "Password reset code issued", x.name); return ok(res, { code, expiresAt: x.resetCode.exp, email: x.email });
    }
    if (path === "/api/admin/profile/save") {
      const c = need(req, res, ["OWNER"]); if (!c) return; const p = c.t.data.profile, b = body.brand ?? {}, name = str(body.name, 80);
      if (name.length < 2) return fail(res, 422, "INVALID", "Enter the restaurant name."); const pm = int(body.pickupMinutes, 5, 120), sc = num(body.serviceChargePct, 0, 20); if (pm === null || sc === null) return fail(res, 422, "INVALID", "Check pickup minutes (5–120) and service charge (0–20%).");
      const accent = str(b.accent, 7) || p.brand.accent, cover = b.cover ?? p.brand.cover, logo = b.logo ?? p.brand.logo ?? ""; if (!/^#[0-9a-fA-F]{6}$/.test(accent)) return fail(res, 422, "INVALID", "Brand colour must be a hex value like #52634A.");
      for (const img of [cover, logo]) if (img && (!IMG.test(img) || img.length > 1.4e6)) return fail(res, 422, "INVALID_IMAGE", "Use a PNG, JPEG or WebP image under about 1 MB.");
      Object.assign(p, { name, description: str(body.description, 300), phone: str(body.phone, 30), hours: str(body.hours, 60), currency: ["INR", "AED", "SGD", "GBP"].includes(body.currency) ? body.currency : "INR", acceptOrders: !!body.acceptOrders, autoAccept: !!body.autoAccept, autoAssign: !!body.autoAssign, guestOrdering: !!body.guestOrdering, pickupMinutes: pm, serviceMode: ["SELF", "TABLE", "HYBRID"].includes(body.serviceMode) ? body.serviceMode : "HYBRID", serviceChargePct: sc, brand: { accent, cover, logo } });
      c.t.name = name; const ns = uniqueSlug(slugify(name), c.t.id); if (ns !== c.t.slug) { if (!c.t.aliases.includes(c.t.slug)) c.t.aliases.push(c.t.slug); c.t.aliases = c.t.aliases.filter((x) => x !== ns); c.t.slug = ns; } return ok(res, { ...p, slug: c.t.slug });
    }
    if (path === "/api/admin/storefront/save") { const c = need(req, res, ["OWNER"]); if (!c) return; const r = cleanStorefront(body, c.t.data.profile.store ?? defaultStorefront()); if (r.error) return fail(res, 422, "INVALID", r.error); c.t.data.profile.store = r.value; return ok(res, r.value); }
    if (path === "/api/admin/payments/config") { const c = need(req, res, ["OWNER"]); if (!c) return; if (!planOf(c.t).features.onlinePayments) return fail(res, 403, "PLAN_FEATURE", `Online payments aren’t included in the ${planOf(c.t).name} plan. Upgrade to Growth or above.`); const r = saveGatewayConfig(c.t.gateway, body); if (r.error) return fail(res, 422, "INVALID", r.error); log(c.u.email, "Payment gateway settings updated", `${c.t.gateway.provider} ${c.t.gateway.mode} ${c.t.gateway.enabled ? "enabled" : "disabled"}`); return ok(res, gatewayView(c.t.gateway, webhookUrlOf(c.t))); }
    if (path === "/api/admin/payments/test") { const c = need(req, res, ["OWNER"]); if (!c) return; const g = c.t.gateway; if (!g.provider) return fail(res, 422, "INVALID", "Choose a provider and save your keys first."); if (limited("gwtest:" + c.u.id, 10, 10 * 60000)) return fail(res, 429, "TOO_MANY", "Too many tests. Wait a few minutes."); return ok(res, await gateways[g.provider].test(credsOf(g), g.mode)); }
    if (path === "/api/admin/plan") {
      const c = need(req, res, ["OWNER"]); if (!c) return; const np = plans.find((p) => p.id === body.planId && p.active); if (!np) return fail(res, 422, "INVALID", "Choose a valid plan."); const us = usage(c.t), over = ["branches", "tables", "products", "staff"].filter((k) => us[k] > np[k]).map((k) => `${us[k]} ${LABEL[k]} (limit ${np[k]})`);
      if (over.length) return fail(res, 409, "OVER_LIMIT", `You’re using ${over.join(", ")}. Reduce usage before switching to ${np.name}.`); const blocked = tenantBlocked(c.t); if (blocked) return fail(res, 403, "TENANT_BLOCKED", blocked);
      c.t.planId = np.id; log(c.u.email, "Plan changed", `${c.t.data.profile.name} → ${np.name}`); return ok(res, summary(c.t));
    }
    if (path === "/api/support/tickets") { const c = need(req, res, ["OWNER"]); if (!c) return; const subject = str(body.subject, 100), text = str(body.body, 2000); if (subject.length < 3 || text.length < 5) return fail(res, 422, "INVALID", "Add a subject and a message."); if (limited("ticket:" + c.u.id, 10, HOUR)) return fail(res, 429, "TOO_MANY", "Too many tickets. Try again later.");
      tickets.push({ id: `T-${1000 + tickets.length + 1}`, tenantId: c.t.id, restaurant: c.t.data.profile.name, subject, priority: ["LOW", "NORMAL", "HIGH"].includes(body.priority) ? body.priority : "NORMAL", status: "OPEN", createdAt: now(), messages: [{ from: c.u.name, role: "restaurant", text, at: now() }] }); return ok(res, tickets.filter((x) => x.tenantId === c.t.id).map(ticketView), 201); }
    if ((mt = path.match(/^\/api\/support\/tickets\/([\w-]+)\/reply$/))) { const c = need(req, res, ["OWNER"]); if (!c) return; const x = tickets.find((k) => k.id === mt[1] && k.tenantId === c.t.id), text = str(body.text, 2000); if (!x || text.length < 2) return fail(res, 422, "INVALID", "Write a reply."); x.messages.push({ from: c.u.name, role: "restaurant", text, at: now() }); if (x.status === "RESOLVED") x.status = "OPEN"; return ok(res, ticketView(x)); }

    /* ================= platform admin ================= */
    if (path.startsWith("/api/platform/admin/")) {
      const u = needPlatform(req, res); if (!u) return; const sub = path.slice("/api/platform/admin/".length), done = (action, target) => { log(u.email, action, target); return ok(res, platformState()); };
      if (sub === "restaurants/status") {
        const t = tenants.get(body.id); if (!t) return fail(res, 404, "NOT_FOUND", "Restaurant not found."); if (t.status === "PENDING_PAYMENT") return fail(res, 409, "PENDING", "This restaurant hasn’t completed payment yet.");
        if (body.action === "SUSPEND" || body.action === "DEACTIVATE") { if (!["SUSPENDED", "INACTIVE"].includes(t.status)) t.prevStatus = t.status; t.status = body.action === "SUSPEND" ? "SUSPENDED" : "INACTIVE"; }
        else if (body.action === "ACTIVATE") { t.status = t.prevStatus ?? "ACTIVE"; if (tstatus(t) === "EXPIRED") { t.status = "ACTIVE"; t.periodEnds = now() + planOf(t).cycleDays * DAY; } } else return fail(res, 422, "INVALID", "Unknown action."); return done(`Restaurant ${t.status.toLowerCase()}`, t.data.profile.name);
      }
      if (sub === "restaurants/plan") { const t = tenants.get(body.id), p = plans.find((x) => x.id === body.planId); if (!t || !p) return fail(res, 404, "NOT_FOUND", "Not found."); t.planId = p.id; return done("Plan changed", `${t.data.profile.name} → ${p.name}`); }
      if (sub === "restaurants/extend") { const t = tenants.get(body.id), d = int(body.days, 1, 365); if (!t || d === null) return fail(res, 422, "INVALID", "Enter 1–365 days."); if (t.status === "TRIAL") t.trialEnds = Math.max(t.trialEnds, now()) + d * DAY; else t.periodEnds = Math.max(t.periodEnds ?? 0, now()) + d * DAY; return done(`Extended by ${d} days`, t.data.profile.name); }
      if (sub === "restaurants/create") { const r = await createTenant({ ...body, mode: "TRIAL", password: "" }); if (r.error) return fail(res, 422, "INVALID", r.error); log(u.email, "Restaurant onboarded", r.tenant.name); return ok(res, { ...platformState(), created: { email: r.email, tempPassword: r.tempPassword } }); }
      if (sub === "restaurants/reset-code") { const t = tenants.get(body.id), o = t && users.find((x) => x.tenantId === t.id && x.role === "OWNER"); if (!o) return fail(res, 404, "NOT_FOUND", "Restaurant owner not found."); if (limited("rcissue:" + u.id, 30, HOUR)) return fail(res, 429, "TOO_MANY", "Too many codes issued."); const code = issueResetCode(o, u); log(u.email, "Backup code issued to owner", t.data.profile.name); return ok(res, { code, expiresAt: o.resetCode.exp, email: o.email }); }
      if (sub === "plans/save") {
        const x = body.plan ?? {}, name = str(x.name, 40), ex = plans.find((p) => p.id === x.id); if (name.length < 2) return fail(res, 422, "INVALID", "Enter the plan name.");
        const price = num(x.price, 0, 1e7), cyc = int(x.cycleDays, 1, 366), tr = int(x.trialDays, 0, 90), br = int(x.branches, 1, 999), st = int(x.staff, 1, 999), tb = int(x.tables, 1, 999), pr = int(x.products, 1, 9999);
        if ([price, cyc, tr, br, st, tb, pr].includes(null)) return fail(res, 422, "INVALID", "Check price, billing days, trial days and limits (whole numbers, 1 or more)."); const id = ex?.id ?? slugify(name); if (!ex && plans.some((p) => p.id === id)) return fail(res, 422, "INVALID", "A plan with this name exists.");
        const f = x.features ?? {}, rec = { id, name, tagline: str(x.tagline, 80), price, cycleDays: cyc, trialDays: tr, branches: br, staff: st, tables: tb, products: pr, features: F({ inventory: !!f.inventory, waiterApp: !!f.waiterApp, onlinePayments: !!f.onlinePayments, advancedReports: !!f.advancedReports, customBranding: !!f.customBranding }), active: !!x.active, highlight: !!x.highlight };
        if (ex) Object.assign(ex, rec); else plans.push(rec); return done(ex ? "Plan updated" : "Plan created", name);
      }
      if (sub === "plans/delete") { const p = plans.find((x) => x.id === body.id); if (!p) return fail(res, 404, "NOT_FOUND", "Plan not found."); const n = [...tenants.values()].filter((t) => t.planId === p.id).length; if (n) return fail(res, 409, "IN_USE", `${n} restaurant${n > 1 ? "s are" : " is"} on this plan. Deactivate it instead.`); plans.splice(plans.indexOf(p), 1); return done("Plan deleted", p.name); }
      if (sub === "coupons/save") {
        const x = body.coupon ?? {}, code = str(x.code, 20).toUpperCase(), ex = coupons.find((c) => c.id === x.id); if (!/^[A-Z0-9]{3,20}$/.test(code)) return fail(res, 422, "INVALID", "Code must be 3–20 letters or numbers."); if (coupons.some((c) => c.id !== ex?.id && c.code === code)) return fail(res, 422, "INVALID", "This code already exists.");
        const type = x.type === "FLAT" ? "FLAT" : "PERCENT", value = num(x.value, 1, type === "PERCENT" ? 100 : 1e6), max = int(x.maxUses, 1, 1e6); if (value === null) return fail(res, 422, "INVALID", type === "PERCENT" ? "Percent must be 1–100." : "Enter an amount above 0."); if (max === null) return fail(res, 422, "INVALID", "Max uses must be 1 or more."); if (x.expires && isNaN(new Date(x.expires))) return fail(res, 422, "INVALID", "Enter a valid expiry date.");
        const rec = { id: ex?.id ?? uid(), code, type, value, maxUses: max, used: ex?.used ?? 0, expires: str(x.expires, 10), plans: (x.plans ?? []).filter((p) => plans.some((q) => q.id === p)), active: !!x.active }; if (ex) Object.assign(ex, rec); else coupons.unshift(rec); return done(ex ? "Coupon updated" : "Coupon created", code);
      }
      if (sub === "coupons/delete") { const i = coupons.findIndex((c) => c.id === body.id); if (i < 0) return fail(res, 404, "NOT_FOUND", "Coupon not found."); const [c] = coupons.splice(i, 1); return done("Coupon deleted", c.code); }
      if (sub === "settings") { const name = str(body.name, 40), email = str(body.supportEmail, 120), td = int(body.trialDays, 0, 90); if (name.length < 2) return fail(res, 422, "INVALID", "Enter the platform name."); if (!isEmail(email)) return fail(res, 422, "INVALID", "Enter a valid support email."); if (td === null) return fail(res, 422, "INVALID", "Trial days must be 0–90."); Object.assign(platform, { name, supportEmail: email, trialDays: td, maintenance: !!body.maintenance, maintenanceMessage: str(body.maintenanceMessage, 200) || platform.maintenanceMessage }); return done("Platform settings updated", name); }
      if (sub === "gateway") { const r = saveGatewayConfig(platformGateway, body); if (r.error) return fail(res, 422, "INVALID", r.error); return done("Platform payment gateway updated", `${platformGateway.provider} ${platformGateway.mode} ${platformGateway.enabled ? "enabled" : "disabled"}`); }
      if (sub === "gateway/test") { if (!platformGateway.provider) return fail(res, 422, "INVALID", "Choose a provider and save your keys first."); if (limited("gwtest:" + u.id, 10, 10 * 60000)) return fail(res, 429, "TOO_MANY", "Too many tests."); return ok(res, await gateways[platformGateway.provider].test(credsOf(platformGateway), platformGateway.mode)); }
      if (sub === "tickets/reply") { const x = tickets.find((k) => k.id === body.id), text = str(body.text, 2000); if (!x || text.length < 2) return fail(res, 422, "INVALID", "Write a reply."); x.messages.push({ from: u.name, role: "platform", text, at: now() }); if (x.status === "OPEN") x.status = "IN_PROGRESS"; return done("Ticket replied", x.id); }
      if (sub === "tickets/status") { const x = tickets.find((k) => k.id === body.id); if (!x || !["OPEN", "IN_PROGRESS", "RESOLVED"].includes(body.status)) return fail(res, 422, "INVALID", "Invalid ticket."); x.status = body.status; return done(`Ticket ${body.status.toLowerCase().replace("_", " ")}`, x.id); }
      if (sub === "announcements/save") { const x = body.announcement ?? {}, ex = announcements.find((a) => a.id === x.id), title = str(x.title, 100), text = str(x.body, 600); if (title.length < 3 || text.length < 5) return fail(res, 422, "INVALID", "Add a title and a message."); const audience = x.audience === "ALL" || plans.some((p) => p.id === x.audience) ? x.audience : "ALL"; const rec = { id: ex?.id ?? uid(), title, body: text, audience, published: !!x.published, date: x.published ? new Date().toISOString().slice(0, 10) : ex?.date ?? "" }; if (ex) Object.assign(ex, rec); else announcements.unshift(rec); return done(rec.published ? "Announcement published" : "Announcement saved", title); }
      if (sub === "announcements/delete") { const i = announcements.findIndex((a) => a.id === body.id); if (i < 0) return fail(res, 404, "NOT_FOUND", "Not found."); announcements.splice(i, 1); return done("Announcement deleted", body.id); }
    }
    return fail(res, 404, "NOT_FOUND", "Not found.");
  } catch (e) { console.error("request error:", e?.message); return fail(res, 500, "INTERNAL", "Something went wrong."); }
  finally { if (m !== "GET") store.mark(); }
});

/* ================= background work ================= */
let busy = false;
setInterval(async () => {
  if (busy) return; busy = true;
  try {
    for (const [k, s] of sessions) if (s.exp < now() || s.abs < now()) sessions.delete(k); for (const [k, r] of recoveryTickets) if (r.exp < now()) recoveryTickets.delete(k);
    for (const t of [...tenants.values()]) {
      if (t.status === "PENDING_PAYMENT" && now() - t.createdAt > DAY) { const sub = subPayments.find((x) => x.tenantId === t.id && x.status === "CREATED"); let paid = false; if (sub) { try { const st = await gateways[sub.provider].fetchStatus(credsOf(platformGateway), { gatewayOrderId: sub.gatewayOrderId, mode: sub.mode }); if (st.status === "PAID") paid = activateSubscription(sub, { paymentId: st.paymentId, amountPaise: st.amountPaise }); } catch { /* try again next tick */ } } if (!paid) removeTenant(t.id); continue; }
      for (const u of users) if (u.tenantId === t.id && duty(u).on && now() - u.duty.since > 14 * HOUR) setDuty(t, u, false);
      for (const o of t.orders) {
        if (o.status === "READY" && o.type === "DINE_IN") autoAssign(t, o);
        if (o.status === "OUT_FOR_DELIVERY" && !o.pickedUpAt && o.assignedAt && now() - o.assignedAt > 120000 && !o.escalated) { o.escalated = true; const w = pickWaiter(t, o.branchId, o.table, [o.waiterId]); notify(t, recipients(t, o.branchId, ["BRANCH_MANAGER", "COUNTER"]), { kind: "ESCALATION", title: `${o.number} not picked up`, body: w ? `${o.waiter} hasn’t collected it. Reassigned to ${w.name}` : `${o.waiter} hasn’t collected ${o.where}`, orderId: o.id }); if (w) assignTo(t, o, w); o.escalated = true; }
        if (o.status === "AWAITING_PAYMENT" && now() - o.createdAt > 30 * 60000) { const p = t.onlinePayments.find((x) => x.id === o.paymentId); let paid = false; if (p) { try { const st = await gateways[p.provider].fetchStatus(credsOf(t.gateway), { gatewayOrderId: p.gatewayOrderId, mode: p.mode }); if (st.status === "PAID") paid = markPaid(t, p, { paymentId: st.paymentId, amountPaise: st.amountPaise }); } catch { /* gateway unreachable */ } } if (!paid) { if (p && p.status === "CREATED") p.status = "EXPIRED"; o.payment = "FAILED"; o.hidden = true; setStatus(o, "CANCELLED", "Payment not completed"); o.reason = "Payment not completed"; } }
      }
      for (const r of t.requests) {
        if (r.status === "RESOLVED") continue; const age = now() - r.createdAt;
        if (age > 90000 && !r.escalated && r.status === "OPEN") { r.escalated = true; notify(t, recipients(t, r.branchId, ["BRANCH_MANAGER", "OWNER"]), { kind: "ESCALATION", title: `Table ${String(r.table).padStart(2, "0")} is waiting`, body: `${REQ_LABEL[r.type]} for ${Math.round(age / 1000)}s${r.assignedName ? `. ${r.assignedName} hasn’t responded` : ""}`, requestId: r.id }); if (r.assignedTo) notify(t, [r.assignedTo], { kind: "REQUEST", title: `Table ${String(r.table).padStart(2, "0")}: ${REQ_LABEL[r.type]}`, body: "Still waiting. Please respond", requestId: r.id }); }
        if (age > 180000 && !r.reassigned && r.status === "OPEN") { r.reassigned = true; const w = pickWaiter(t, r.branchId, r.table, r.assignedTo ? [r.assignedTo] : []); if (w) reassignRequest(t, r, w); }
      }
      t.requests = t.requests.filter((r) => r.status !== "RESOLVED" || now() - (r.resolvedAt ?? 0) < 30 * 60000);
    }
    store.mark(); store.save(buildDb());
  } catch (e) { console.error("background error:", e?.message); } finally { busy = false; }
}, 5000);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { try { store.flush(buildDb()); } catch { /* ignore */ } process.exit(0); });
server.listen(PORT, () => console.log(`fudoo dev-server on http://localhost:${PORT}  ·  data: ${DATA_DIR}  ·  ${PROD ? "production" : "development"} mode`));
