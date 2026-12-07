// End-to-end rule checks. Run: node smoke.mjs   (it starts its own server on a temp, encrypted data dir)
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const PORT = 4150, B = `http://localhost:${PORT}`, DIR = fs.mkdtempSync(path.join(os.tmpdir(), "fudoo-e2e-")), ADMIN_PW = "Admin-pass-1234", ORIGIN = "http://localhost:3001";
let pass = 0, failN = 0, child;
const t = (name, cond, extra = "") => { cond ? pass++ : failN++; console.log(`${cond ? "PASS" : "FAIL"}  ${name}${cond ? "" : "  " + String(extra).slice(0, 300)}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function start() {
  child = spawn("node", ["server.mjs"], { env: { ...process.env, PORT: String(PORT), FUDOO_DATA_DIR: DIR, FUDOO_ADMIN_EMAIL: "admin@fudoo.test", FUDOO_ADMIN_PASSWORD: ADMIN_PW }, stdio: ["ignore", "pipe", "pipe"] });
  child.stderr.on("data", (d) => process.stderr.write(d)); for (let i = 0; i < 50; i++) { try { if ((await fetch(B + "/api/health")).ok) return; } catch { /* waiting */ } await sleep(100); }
  throw new Error("server did not start");
}
const stop = async () => { child.kill("SIGTERM"); await sleep(400); };
const actor = (name) => ({ name, cookie: "" });
async function call(a, p, body, headers = {}) {
  const r = await fetch(B + p, { method: body === undefined ? "GET" : "POST", headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(a?.cookie ? { Cookie: a.cookie } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(";"), [k, v] = kv.split("="); if (k === "fudoo_sid") a.cookie = v ? `fudoo_sid=${v}` : ""; }
  const j = await r.json(); j._status = r.status; return j;
}
const login = async (a, email, password) => call(a, "/api/auth/login", { email, password });
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
await start();

/* ---------- 1. empty start, sign-in security ---------- */
const admin = actor("admin"), pa = await login(admin, "admin@fudoo.test", ADMIN_PW);
t("platform admin signs in with the configured password", pa.success && pa.data.home === "platform" && !pa.data.user.mustChange);
t("session token is never in the response body (HttpOnly cookie only)", !JSON.stringify(pa).includes(admin.cookie.split("=")[1]) && admin.cookie.startsWith("fudoo_sid="));
const st0 = (await call(admin, "/api/platform/admin/state")).data;
t("fresh platform has NO seeded restaurants, coupons, payments, tickets or announcements", st0.restaurants.length === 0 && st0.coupons.length === 0 && st0.payments.length === 0 && st0.tickets.length === 0 && st0.announcements.length === 0);
t("wrong password is refused with a generic message", (await login(actor("x"), "admin@fudoo.test", "nope")).error?.message === "Wrong email or password." && (await login(actor("x"), "nobody@x.com", "nope")).error?.message === "Wrong email or password.");

/* ---------- 2. signup creates an EMPTY workspace visible to the platform admin ---------- */
const owner = actor("owner"), su = await call(owner, "/api/public/signup", { planId: "growth", mode: "TRIAL", name: "Spice Route", ownerName: "Ananya Reddy", email: "Owner@Spice.test", phone: "+91 98765 43210", city: "Hyderabad", password: "Owner-pass-123" });
t("trial signup signs the owner in", su.success && su.data.home === "admin" && owner.cookie.startsWith("fudoo_sid="), JSON.stringify(su));
t("signup rejects weak passwords", (await call(actor("y"), "/api/public/signup", { planId: "growth", mode: "TRIAL", name: "Weak", ownerName: "Weak Owner", email: "weak@x.com", phone: "9876543210", password: "short" })).error?.code === "INVALID");
const state0 = (await call(owner, "/api/admin/state")).data;
t("new workspace starts empty (no menu, tables, staff beyond the owner)", state0.products.length === 0 && state0.categories.length === 0 && state0.tables.length === 0 && state0.staff.length === 1 && state0.branches.length === 1);
const dash0 = (await call(owner, "/api/admin/stats?branch=all&range=today")).data, rep0 = (await call(owner, "/api/admin/reports?days=7")).data;
t("dashboard and reports are real (all zero, empty) for a new workspace", dash0.empty === true && dash0.kpis.revenue.value === 0 && rep0.totals.gross === 0 && rep0.rows.length === 7 && rep0.topDishes.length === 0);
const st1 = (await call(admin, "/api/platform/admin/state")).data; t("platform admin sees the new restaurant immediately", st1.restaurants.length === 1 && st1.restaurants[0].name === "Spice Route" && st1.restaurants[0].email === "owner@spice.test");
t("duplicate email is refused (case-insensitive)", (await call(actor("z"), "/api/public/signup", { planId: "starter", mode: "TRIAL", name: "Other", ownerName: "Other Owner", email: "OWNER@spice.test", phone: "9876543210", password: "Another-pass-1" })).error?.message.includes("already exists"));

/* ---------- 3. menu, branches, tables ---------- */
const B1 = state0.branches[0].id, stations = state0.stations;
const br2 = (await call(owner, "/api/admin/branches/save", { item: { name: "Madhapur", address: "Ayyappa Society, Madhapur", phone: "+91 40 2311 2200", modes: ["DINE_IN", "TAKEAWAY"], active: true } })).data, B2 = br2.id;
await call(owner, "/api/admin/branches/save", { item: { id: B1, name: "Jubilee Hills", address: "Road No. 36, Jubilee Hills", phone: "+91 40 2355 1100", modes: ["DINE_IN", "TAKEAWAY"], active: true } });
const cat = (await call(owner, "/api/admin/categories/save", { item: { branchId: B1, name: "Mains", active: true } })).data, cat2 = (await call(owner, "/api/admin/categories/save", { item: { branchId: B1, name: "Drinks", active: true } })).data;
const stn = stations.find((s) => s.branchId === B1), bev = (await call(owner, "/api/admin/stations/save", { item: { branchId: B1, name: "Beverage station", active: true } })).data;
const prod = (await call(owner, "/api/admin/products/save", { item: { branchId: B1, name: "Paneer Butter Masala", categoryId: cat.id, price: 300, tax: 5, food: "VEG", prep: 18, stationId: stn.id, groups: [], available: true, active: true, popular: true, imageUrl: png } })).data;
const lassi = (await call(owner, "/api/admin/products/save", { item: { branchId: B1, name: "Mango Lassi", categoryId: cat2.id, price: 110, tax: 5, food: "VEG", prep: 5, stationId: bev.id, groups: [], available: true, active: true } })).data;
t("owner builds a menu with a photo", prod?.imageUrl === png && lassi?.id);
t("menus are per branch (Madhapur has none yet)", (await call(null, `/api/public/menu?slug=spice-route&branch=${B2}`)).data.items.length === 0 && (await call(null, `/api/public/menu?slug=spice-route&branch=${B1}`)).data.items.length === 2);
const tbls = []; for (const n of [1, 2, 3, 8]) { const x = (await call(owner, "/api/admin/tables/save", { item: { branchId: B1, number: n, capacity: 4 } })).data; const q = (await call(owner, "/api/admin/tables/qr", { id: x.id, action: "generate" })).data; tbls.push(q); }
const tok = (n) => tbls.find((x) => Number(x.number) === n).qrToken;

/* ---------- 4. staff accounts ---------- */
const mk = async (name, email, role, extra = {}) => (await call(owner, "/api/admin/staff/save", { name, email, role, branchIds: [B1], ...extra }));
const sMgr = await mk("Suresh Kumar", "manager@spice.test", "BRANCH_MANAGER"), sChef = await mk("Ravi Teja", "chef@spice.test", "CHEF"), sCtr = await mk("Farah Ali", "counter@spice.test", "COUNTER"), sW1 = await mk("Kiran", "kiran@spice.test", "WAITER", { tables: [1, 2, 3] }), sW2 = await mk("Mohan", "mohan@spice.test", "WAITER", { tables: [8] });
t("staff are created with one-time temporary passwords", [sMgr, sChef, sCtr, sW1, sW2].every((r) => r.success && /^[A-Za-z0-9]{12}$/.test(r.data.tempPassword)), JSON.stringify(sMgr));
const mgr = actor("mgr"), chef = actor("chef"), ctr = actor("ctr"), kiran = actor("kiran"), mohan = actor("mohan");
for (const [a, e, r] of [[mgr, "manager@spice.test", sMgr], [chef, "chef@spice.test", sChef], [ctr, "counter@spice.test", sCtr], [kiran, "kiran@spice.test", sW1], [mohan, "mohan@spice.test", sW2]]) { const l = await login(a, e, r.data.tempPassword); t(`${e} can sign in with the temporary password`, l.success && l.data.user.mustChange === true, JSON.stringify(l)); }
t("until the password is changed, every other API is blocked", (await call(chef, "/api/snapshot")).error?.code === "PASSWORD_CHANGE_REQUIRED");
t("changing it needs the current password", (await call(chef, "/api/account/password", { current: "wrong-wrong-1", next: "Chef-pass-123" })).error?.code === "BAD_PASSWORD");
for (const [a, pw, r] of [[mgr, "Mgr-pass-1234", sMgr], [chef, "Chef-pass-123", sChef], [ctr, "Ctr-pass-1234", sCtr], [kiran, "Kiran-pass-12", sW1], [mohan, "Mohan-pass-12", sW2]]) { const c = await call(a, "/api/account/password", { current: r.data.tempPassword, next: pw }); t(`${r.data.user.email} sets a new password and continues`, c.success && (await call(a, "/api/auth/me")).data.user.mustChange === false, JSON.stringify(c)); }
t("the temporary password stops working", !(await login(actor("t"), "chef@spice.test", sChef.data.tempPassword)).success);
t("chef cannot open the restaurant admin", (await call(chef, "/api/admin/state"))._status === 403); t("waiter cannot read payment settings", (await call(kiran, "/api/admin/payments/config"))._status === 403); t("manager cannot read payment settings (owner only)", (await call(mgr, "/api/admin/payments/config"))._status === 403);
const ms = (await call(mgr, "/api/admin/state")).data; t("manager state is limited to their branch", ms.branches.length === 1 && ms.staff.every((s) => s.role !== "OWNER"));
t("manager cannot change the owner's plan or storefront", (await call(mgr, "/api/admin/plan", { planId: "starter" }))._status === 403 && (await call(mgr, "/api/admin/storefront/save", { theme: "mint" }))._status === 403);
t("manager edits price in their own branch", (await call(mgr, "/api/admin/products/save", { item: { ...prod, price: 310 } })).data?.price === 310);
t("manager can't create a dish in another branch", (await call(mgr, "/api/admin/products/save", { item: { branchId: B2, name: "Sneaky", categoryId: cat.id, price: 10, food: "VEG", prep: 5, available: true, active: true } })).error?.code === "FORBIDDEN");

/* ---------- 5. password recovery, three ways ---------- */
const rc = await call(owner, "/api/admin/staff/reset-code", { id: sChef.data.user.id }); t("owner issues a 6-digit code for staff", /^\d{6}$/.test(rc.data?.code ?? ""), JSON.stringify(rc));
t("a wrong code is refused", (await call(null, "/api/auth/recover/code", { email: "chef@spice.test", code: "000000", password: "Chef-new-pass-9" })).error?.code === "BAD_CODE");
t("the right code sets a new password", (await call(null, "/api/auth/recover/code", { email: "chef@spice.test", code: rc.data.code, password: "Chef-new-pass-9" })).success && (await login(chef, "chef@spice.test", "Chef-new-pass-9")).success);
t("the code is single-use", (await call(null, "/api/auth/recover/code", { email: "chef@spice.test", code: rc.data.code, password: "Chef-third-pass-9" })).error?.code === "BAD_CODE");
const rc2 = await call(owner, "/api/admin/staff/reset-code", { id: sChef.data.user.id }); let locked = 0; for (let i = 0; i < 6; i++) { const r = await call(null, "/api/auth/recover/code", { email: "chef@spice.test", code: "999999", password: "Whatever-pass-1" }); if (r.error?.code === "BAD_CODE") locked++; } t("five wrong guesses burn the code (even the right one then fails)", locked >= 5 && !(await call(null, "/api/auth/recover/code", { email: "chef@spice.test", code: rc2.data.code, password: "Whatever-pass-1" })).success);
t("branch managers can issue staff codes too, but not for the owner", (await call(mgr, "/api/admin/staff/reset-code", { id: sW1.data.user.id })).success && (await call(mgr, "/api/admin/staff/reset-code", { id: state0.staff[0].id }))._status === 404);
const oc = await call(admin, "/api/platform/admin/restaurants/reset-code", { id: st1.restaurants[0].id }); t("platform admin issues a backup code for an owner", /^\d{6}$/.test(oc.data?.code ?? "") && oc.data.email === "owner@spice.test");
t("owner resets with it", (await call(null, "/api/auth/recover/code", { email: "owner@spice.test", code: oc.data.code, password: "Owner-pass-456" })).success && (await login(owner, "owner@spice.test", "Owner-pass-456")).success);
const ph = await call(null, "/api/auth/recover/phone/start", { email: "owner@spice.test" }); t("mobile-number recovery: wrong number refused", (await call(null, "/api/auth/recover/phone/verify", { ticket: ph.data.ticket, phone: "9000000000" })).error?.code === "PHONE_MISMATCH");
t("…reset needs the number to be verified first", (await call(null, "/api/auth/recover/reset", { ticket: ph.data.ticket, password: "Owner-pass-789" })).error?.code === "BAD_TICKET");
t("…right number (any formatting) lets the owner reset", (await call(null, "/api/auth/recover/phone/verify", { ticket: ph.data.ticket, phone: "+91 98765-43210" })).success && (await call(null, "/api/auth/recover/reset", { ticket: ph.data.ticket, password: "Owner-pass-789" })).success && (await login(owner, "owner@spice.test", "Owner-pass-789")).success);
t("an unknown email gets the same flow (no account enumeration)", (await call(null, "/api/auth/recover/phone/start", { email: "ghost@nowhere.com" })).success);
t("staff can't use the phone route", (await (async () => { const x = await call(null, "/api/auth/recover/phone/start", { email: "kiran@spice.test" }); return (await call(null, "/api/auth/recover/phone/verify", { ticket: x.data.ticket, phone: "9876543210" })).success; })()) === false);
t("recovery key needs the owner's password to create", (await call(owner, "/api/account/recovery-key", { password: "wrong-password-1" })).error?.code === "BAD_PASSWORD");
const rk = await call(owner, "/api/account/recovery-key", { password: "Owner-pass-789" }); t("recovery key is xxxx-xxxx-xxxx-xxxx with upper, lower and digits", /^[A-Za-z0-9]{4}(-[A-Za-z0-9]{4}){3}$/.test(rk.data?.key ?? "") && /[A-Z]/.test(rk.data.key) && /[a-z]/.test(rk.data.key) && /\d/.test(rk.data.key));
const used = await call(null, "/api/auth/recover/key", { email: "owner@spice.test", key: rk.data.key.replace(/-/g, " "), password: "Owner-pass-000" }); t("the key resets the password and ROTATES (a new key is returned)", used.success && used.data.newKey !== rk.data.key && /^[A-Za-z0-9]{4}(-[A-Za-z0-9]{4}){3}$/.test(used.data.newKey) && (await login(owner, "owner@spice.test", "Owner-pass-000")).success);
t("the used key no longer works; the new one does", (await call(null, "/api/auth/recover/key", { email: "owner@spice.test", key: rk.data.key, password: "Owner-pass-111" })).error?.code === "BAD_KEY" && (await call(null, "/api/auth/recover/key", { email: "owner@spice.test", key: used.data.newKey, password: "Owner-pass-222" })).success);
await login(owner, "owner@spice.test", "Owner-pass-222");

/* ---------- 6. ordering, privacy, kitchen, duty, auto-assign, requests ---------- */
const order = (token, items, extra = {}) => call(null, "/api/orders", { type: "DINE_IN", tableToken: token, paymentMethod: "PAY_AT_COUNTER", items, ...extra });
const snap = async (a) => (await call(a, "/api/snapshot")).data;
await call(kiran, "/api/duty", { on: true });
const o1 = (await order(tok(1), [{ productId: prod.id, quantity: 1 }, { productId: lassi.id, quantity: 2 }], { name: "Rahul", phone: "9811122233" })).data; t("customer orders from a table QR", o1?.id && o1.where === "Table 01");
t("customer phone is never in the public view", !JSON.stringify(o1).includes("9811122233") && !("phone" in o1) && !("phoneEnc" in o1));
const sn = await snap(ctr); const so = sn.orders.find((o) => o.id === o1.id); t("staff see a MASKED phone and no ciphertext", so.phoneMasked === "•••••• 2233" && !JSON.stringify(sn).includes("9811122233") && !("phoneEnc" in so));
t("revealing a phone is allowed for counter/manager/owner (and logged), not for waiters", (await call(ctr, `/api/orders/${o1.id}/reveal-phone`, {})).data?.phone === "9811122233" && (await call(kiran, `/api/orders/${o1.id}/reveal-phone`, {}))._status === 403);
const cu = (await call(owner, "/api/admin/customers")).data; t("customers list shows masked numbers only", cu.length === 1 && cu[0].phoneMasked === "•••••• 2233" && !JSON.stringify(cu).includes("98111"));
const tA = (await call(null, "/api/public/table?token=" + tok(1))).data, tB = (await call(null, "/api/public/table?token=" + tok(2))).data;
t("table 1 sees its order; table 2 sees nothing of it", tA.orders.length === 1 && tB.orders.length === 0 && tB.sessionId === null);
t("an order id alone reveals nothing; another table's QR can't read it", !(await call(null, `/api/public/orders/${o1.id}`)).success && !(await call(null, `/api/public/orders/${o1.id}?token=${tok(2)}`)).success && (await call(null, `/api/public/orders/${o1.id}?token=${tok(1)}`)).success);
t("chef was alerted to the new order", (await snap(chef)).notifications.some((n) => n.kind === "ORDER_NEW" && n.orderId === o1.id));
await call(chef, `/api/orders/${o1.id}/accept`, {}); const ra = await call(chef, `/api/orders/${o1.id}/stations/Main%20kitchen`, { status: "READY" }), rb = await call(chef, `/api/orders/${o1.id}/stations/Beverage%20station`, { status: "READY" });
t("two stations: partial readiness then ready → auto-assigned to the on-duty waiter", ra.data.status === "PARTIALLY_READY" && rb.data.waiter === "Kiran" && rb.data.status === "OUT_FOR_DELIVERY", JSON.stringify(rb));
t("off-duty waiter gets no alert; assigned waiter does", !(await snap(mohan)).notifications.some((n) => n.kind === "ASSIGNED") && (await snap(kiran)).notifications.some((n) => n.kind === "ASSIGNED" && n.orderId === o1.id));
const rq = await call(null, `/api/tables/${tok(1)}/requests`, { type: "CALL_WAITER" }); t("call-waiter goes to the on-duty waiter and informs the manager", rq.data.assignedName === "Kiran" && (await snap(mgr)).notifications.some((n) => n.requestId === rq.data.id && /Kiran/.test(n.body)));
t("waiter acknowledges; customer sees who is coming", (await call(kiran, `/api/requests/${rq.data.id}/ack`, {})).data.status === "ACKNOWLEDGED" && (await call(null, "/api/public/table?token=" + tok(1))).data.requests[0].assignedName === "Kiran");
await call(kiran, `/api/orders/${o1.id}/pickup`, {}); await call(kiran, `/api/orders/${o1.id}/complete`, {});

/* ---------- 7. billing ---------- */
const sess = (await snap(ctr)).sessions.find((s) => s.table === 1), bill = (await call(ctr, "/api/bills/generate", { sessionId: sess.id })).data;
t("bill maths is exact (tax by slab, no service charge, round-off)", bill.subtotal === 530 && bill.total === bill.subtotal - bill.discount + bill.tax + bill.serviceCharge + bill.roundOff && bill.number.startsWith("INV-"), JSON.stringify(bill));
const half = Math.floor(bill.total / 2), p1 = await call(ctr, `/api/bills/${bill.id}/pay`, { method: "CASH", amount: half }, { "Idempotency-Key": "k1" }), p1b = await call(ctr, `/api/bills/${bill.id}/pay`, { method: "CASH", amount: half }, { "Idempotency-Key": "k1" });
t("split payment, idempotent retry", p1.data.payments.length === 1 && p1b.data.payments.length === 1 && p1.data.status === "OPEN"); const p2 = await call(ctr, `/api/bills/${bill.id}/pay`, { method: "UPI", amount: bill.total - half, reference: "UPI1" });
t("bill settles and the table session closes", p2.data.status === "PAID" && !(await snap(ctr)).sessions.some((s) => s.id === sess.id));
const rep1 = (await call(owner, "/api/admin/reports?days=7")).data; t("reports now show REAL numbers from that order and its payments", rep1.totals.orders === 1 && rep1.totals.gross === 530 && rep1.totals.collected === bill.total && rep1.topDishes[0].name && rep1.paymentMix.some((m) => m.method === "CASH") && rep1.paymentMix.some((m) => m.method === "UPI"), JSON.stringify(rep1.totals));
const dash1 = (await call(owner, "/api/admin/stats?branch=all&range=today")).data; t("dashboard shows the real order", dash1.empty === false && dash1.kpis.orders.value === 1 && dash1.kpis.revenue.value === o1.total && dash1.popularItems.length === 2);

/* ---------- 8. online payments (tenant's own gateway) ---------- */
const cfg0 = (await call(owner, "/api/admin/payments/config")).data; t("gateway starts disconnected; docs links are provided", cfg0.provider === null && cfg0.providers.find((p) => p.key === "razorpay").docs.every(([, u]) => u.startsWith("https://")) && cfg0.webhookUrl.includes("/api/webhooks/tenant/"));
t("online payment is refused until the owner connects a gateway", (await order(tok(3), [{ productId: lassi.id, quantity: 1 }], { paymentMethod: "ONLINE", phone: "9811122233" })).error?.code === "ONLINE_UNAVAILABLE");
t("Razorpay key must match the test/live switch", (await call(owner, "/api/admin/payments/config", { provider: "razorpay", mode: "live", enabled: true, creds: { keyId: "rzp_test_abc", keySecret: "s", webhookSecret: "w" } })).error?.message.includes("rzp_live_"));
t("enabling needs every required field", (await call(owner, "/api/admin/payments/config", { provider: "cashfree", mode: "test", enabled: true, creds: { appId: "x" } })).error?.message.includes("Client secret"));
const saveRz = await call(owner, "/api/admin/payments/config", { provider: "razorpay", mode: "test", enabled: false, creds: { keyId: "rzp_test_ABCDEFGH1234", keySecret: "super-secret-value", webhookSecret: "hook-secret" } });
t("saved keys are never returned (secrets show only 'set')", saveRz.success && saveRz.data.fields.keySecret.set === true && !JSON.stringify(saveRz).includes("super-secret-value") && !JSON.stringify(await call(owner, "/api/admin/payments/config")).includes("hook-secret") && saveRz.data.fields.keyId.preview.includes("…"));
const hook = saveRz.data.webhookUrl.replace(B, ""); const badHook = await fetch(B + hook, { method: "POST", body: JSON.stringify({ event: "payment.captured" }), headers: { "X-Razorpay-Signature": "bad" } }); t("webhooks with a bad signature are rejected", badHook.status === 400);
t("unknown webhook keys are rejected", (await fetch(B + "/api/webhooks/tenant/nope", { method: "POST", body: "{}" })).status === 404);
const sim = await call(owner, "/api/admin/payments/config", { provider: "simulator", mode: "test", enabled: true, creds: {} }); t("test simulator can be enabled in development", sim.success && sim.data.enabled);
const on = await order(tok(3), [{ productId: lassi.id, quantity: 2 }], { paymentMethod: "ONLINE", phone: "9811122233", name: "Online Guest" }); t("online order is created awaiting payment with checkout details", on.success && on.data.status === "AWAITING_PAYMENT" && on.data.payment.provider === "simulator", JSON.stringify(on));
t("…and is invisible to the kitchen until it's paid", !(await snap(chef)).orders.some((o) => o.id === on.data.id) && !(await snap(chef)).notifications.some((n) => n.orderId === on.data.id));
t("the customer can't mark it paid by themselves", (await call(null, "/api/payments/verify", { orderId: on.data.id, k: on.data.ownerKey, payload: {} })).data?.status === "CREATED");
const paid = await call(null, "/api/payments/simulator/complete", { orderId: on.data.id, k: on.data.ownerKey, outcome: "SUCCESS" }); t("gateway success (via the signed-webhook path) pays the order", paid.data.status === "PAID" && paid.data.order.status === "PENDING_CONFIRMATION" && paid.data.order.payment === "PAID", JSON.stringify(paid));
t("…then the chef is alerted and the order appears", (await snap(chef)).orders.some((o) => o.id === on.data.id) && (await snap(chef)).notifications.some((n) => n.orderId === on.data.id));
t("a repeated success event is harmless", (await call(null, "/api/payments/simulator/complete", { orderId: on.data.id, k: on.data.ownerKey, outcome: "SUCCESS" })).data.status === "PAID");
t("customer without the key can't touch another order's payment", !(await call(null, "/api/payments/simulator/complete", { orderId: on.data.id, k: "wrong", outcome: "FAIL" })).success);
const bOn = (await call(ctr, "/api/bills/generate", { sessionId: (await snap(ctr)).sessions.find((s) => s.table === 3).id })).data; t("the bill already counts the online payment", bOn.payments.some((p) => p.method === "ONLINE" && p.amount === on.data.total) && bOn.paid === on.data.total && bOn.status === "PAID", JSON.stringify(bOn));
const list = (await call(mgr, "/api/admin/payments/list")).data, payId = list[0].id; t("manager can see online payments", list.length === 1 && list[0].status === "PAID");
t("refund needs a reason and a valid amount", !(await call(mgr, `/api/payments/${payId}/refund`, { amount: 9999, reason: "too much" })).success && !(await call(mgr, `/api/payments/${payId}/refund`, { amount: 50, reason: "" })).success);
const rf1 = await call(mgr, `/api/payments/${payId}/refund`, { amount: 50, reason: "Spilled drink" }, { "Idempotency-Key": "rf1" }), rf1b = await call(mgr, `/api/payments/${payId}/refund`, { amount: 50, reason: "Spilled drink" }, { "Idempotency-Key": "rf1" });
t("partial refund, retry doesn't refund twice", rf1.data.status === "PARTIALLY_REFUNDED" && rf1.data.refunded === 50 && rf1b.data.refunded === 50, JSON.stringify([rf1, rf1b])); const rf2 = await call(owner, `/api/payments/${payId}/refund`, { amount: on.data.total - 50, reason: "Order cancelled" });
t("full refund closes the payment", rf2.data.status === "REFUNDED" && (await call(mgr, "/api/admin/payments/list")).data[0].refunded === on.data.total); t("staff without refund rights can't refund", (await call(kiran, `/api/payments/${payId}/refund`, { amount: 1, reason: "nope" }))._status === 403);
const fl = await order(tok(8), [{ productId: lassi.id, quantity: 1 }], { paymentMethod: "ONLINE", phone: "9811122233" }); await call(null, "/api/payments/simulator/complete", { orderId: fl.data.id, k: fl.data.ownerKey, outcome: "FAIL" }); t("a failed payment cancels the held order and the kitchen never sees it", (await call(null, `/api/public/orders/${fl.data.id}?k=${fl.data.ownerKey}`)).data.status === "CANCELLED" && !(await snap(chef)).orders.some((o) => o.id === fl.data.id));
const starter = actor("starter"); await call(starter, "/api/public/signup", { planId: "starter", mode: "TRIAL", name: "Tiny Cafe", ownerName: "Tiny Owner", email: "tiny@cafe.test", phone: "9123456789", password: "Tiny-pass-1234" }); t("Starter plan can't enable online payments", (await call(starter, "/api/admin/payments/config", { provider: "simulator", mode: "test", enabled: true, creds: {} })).error?.code === "PLAN_FEATURE");

/* ---------- 9. storefront customization ---------- */
const sf = await call(owner, "/api/admin/storefront/save", { theme: "midnight", font: "modern", layout: "grid", hero: "minimal", imageShape: "circle", radius: "pill", showPopular: false, welcome: "Welcome to Spice Route", social: { instagram: "https://instagram.com/spiceroute" } });
t("owner customizes the ordering page", sf.success && sf.data.theme === "midnight" && sf.data.layout === "grid" && sf.data.showPopular === false); t("invalid values are ignored; unsafe links are refused", (await call(owner, "/api/admin/storefront/save", { theme: "<script>" })).data.theme === "midnight" && (await call(owner, "/api/admin/storefront/save", { social: { website: "javascript:alert(1)" } })).error);
t("customers receive the customization with the menu", (await call(null, "/api/public/menu?slug=spice-route")).data.restaurant.store.theme === "midnight");
const pr = (await call(owner, "/api/admin/state")).data.profile; await call(owner, "/api/admin/profile/save", { ...pr, name: "ukusa", brand: pr.brand }); t("renaming the restaurant renames its address; the old link still works", (await call(null, "/api/public/menu?slug=ukusa")).data.restaurant.slug === "ukusa" && (await call(null, "/api/public/menu?slug=spice-route")).data.restaurant.slug === "ukusa");

/* ---------- 10. subscription purchase through the PLATFORM gateway ---------- */
t("purchase is unavailable until the platform admin connects a gateway", (await call(null, "/api/public/signup", { planId: "starter", mode: "BUY", name: "Buyer", ownerName: "Buyer Owner", email: "buyer@x.test", phone: "9000011111", password: "Buyer-pass-123" })).error?.code === "PAYMENTS_OFF");
t("only the platform admin can set it", (await call(owner, "/api/platform/admin/gateway", { provider: "simulator", enabled: true }))._status === 403);
const pg = await call(admin, "/api/platform/admin/gateway", { provider: "simulator", mode: "test", enabled: true, creds: {} }); t("platform admin connects the gateway", pg.success && pg.data.gateway.enabled && !JSON.stringify(pg).includes("credsEnc"));
await call(admin, "/api/platform/admin/coupons/save", { coupon: { code: "LAUNCH20", type: "PERCENT", value: 20, maxUses: 5, expires: "2030-01-01", plans: [], active: true } });
const buy = await call(actor("b"), "/api/public/signup", { planId: "starter", mode: "BUY", name: "Buyer Bistro", ownerName: "Buyer Owner", email: "buyer@x.test", phone: "9000011111", password: "Buyer-pass-123", coupon: "launch20" });
t("buying starts a payment (coupon applied) and holds the workspace", buy.success && buy.data.paid === false && buy.data.amount === 1199 && buy.data.checkout.type === "SIMULATOR", JSON.stringify(buy)); t("the buyer can't sign in before paying", !(await login(actor("b2"), "buyer@x.test", "Buyer-pass-123")).success);
const sub = await call(null, "/api/public/checkout/simulator", { paymentId: buy.data.paymentId, outcome: "SUCCESS" }); t("payment success activates the workspace", sub.data.paid === true && (await login(actor("b3"), "buyer@x.test", "Buyer-pass-123")).success);
const ps = (await call(admin, "/api/platform/admin/state")).data; t("platform admin sees the real payment and the coupon use", ps.payments.length === 1 && ps.payments[0].amount === 1199 && ps.payments[0].status === "PAID" && ps.coupons[0].used === 1 && ps.restaurants.length === 3, JSON.stringify(ps.payments));

/* ---------- 11. support, announcements, suspension ---------- */
const tk = await call(owner, "/api/support/tickets", { subject: "Printer question", body: "How do I print a QR?", priority: "NORMAL" }); t("owner opens a ticket; platform admin replies", tk.success && (await call(admin, "/api/platform/admin/tickets/reply", { id: tk.data[0].id, text: "Use Download PDF." })).success && (await call(owner, "/api/support/tickets")).data[0].messages.length === 2);
await call(admin, "/api/platform/admin/announcements/save", { announcement: { title: "New feature", body: "Online payments are live.", audience: "ALL", published: true } }); t("published announcements reach restaurant users", (await call(mgr, "/api/announcements")).data.length === 1);
const spiceId = (await call(admin, "/api/platform/admin/state")).data.restaurants.find((r) => r.name === "ukusa").id; await call(admin, "/api/platform/admin/restaurants/status", { id: spiceId, action: "SUSPEND" });
t("suspending a restaurant blocks its writes and closes its customer menu", (await call(owner, "/api/admin/categories/save", { item: { branchId: B1, name: "X", active: true } })).error?.code === "TENANT_BLOCKED" && (await call(null, "/api/public/menu?slug=ukusa")).data.restaurant.open === false); await call(admin, "/api/platform/admin/restaurants/status", { id: spiceId, action: "ACTIVATE" });

/* ---------- 12. CSRF / CORS ---------- */
const evil = await fetch(B + "/api/duty", { method: "POST", headers: { "Content-Type": "application/json", Cookie: kiran.cookie, Origin: "https://evil.example" }, body: JSON.stringify({ on: false }) }); t("cookie-authenticated requests from foreign origins are blocked", evil.status === 403);
const good = await fetch(B + "/api/auth/me", { headers: { Cookie: owner.cookie, Origin: ORIGIN } }); t("allowed origins get credentialed CORS; foreign origins get none", good.headers.get("access-control-allow-origin") === ORIGIN && good.headers.get("access-control-allow-credentials") === "true" && !(await fetch(B + "/api/auth/me", { headers: { Origin: "https://evil.example" } })).headers.get("access-control-allow-origin"));
t("security headers are set", good.headers.get("x-content-type-options") === "nosniff" && good.headers.get("cache-control") === "no-store");

/* ---------- 13. encryption at rest + persistence across a restart ---------- */
await sleep(5600); await stop(); const file = fs.readFileSync(path.join(DIR, "store.enc"), "utf8");
t("the data file is encrypted: no emails, phone numbers, names or gateway secrets in plaintext", !/owner@spice\.test|9811122233|9876543210|super-secret-value|hook-secret|Ananya|Paneer/.test(file) && file.startsWith("enc:v1:"));
await start(); const o2 = actor("owner2"), again = await login(o2, "owner@spice.test", "Owner-pass-222");
t("after a restart the owner signs in with the same password and all data is still there", again.success && (await call(o2, "/api/admin/state")).data.products.length === 2 && (await call(o2, "/api/admin/reports?days=7")).data.totals.orders >= 1);
t("secrets survive encrypted: the gateway is still configured", (await call(o2, "/api/admin/payments/config")).data.provider === "simulator");
await stop(); fs.rmSync(DIR, { recursive: true, force: true });
console.log(`\n${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
