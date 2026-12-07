// Payment gateway adapters. Each client (restaurant) connects THEIR OWN account; funds go straight to their bank. We only create orders,
// verify payments (client signature + server-to-server status check + signed webhooks) and issue refunds.
// Endpoints/signatures follow the official docs linked in DOCS. Razorpay, Cashfree and PhonePe adapters could not be exercised against the live
// services from the build environment (no network or credentials): test them in each provider's sandbox before going live.
import crypto from "node:crypto";
import { safeEqual } from "./security.mjs";

export const DOCS = {
  razorpay: [["Create an Order (API)", "https://razorpay.com/docs/api/orders/create/"], ["Standard Checkout integration", "https://razorpay.com/docs/developer-tools/integrations/standard-checkout/"], ["Webhooks and signature validation", "https://razorpay.com/docs/webhooks/"]],
  cashfree: [["Payment Gateway API overview", "https://www.cashfree.com/docs/api-reference/payments/overview"], ["Create Order API", "https://www.cashfree.com/docs/api-reference/payments/latest/orders/create-order"], ["Cashfree documentation home", "https://www.cashfree.com/docs/"]],
  phonepe: [["PhonePe developer docs", "https://developer.phonepe.com/"], ["Standard Checkout: webhooks", "https://developer.phonepe.com/payment-gateway/website-integration/standard-checkout/api-integration/api-reference/webhook"]],
};
export const PROVIDERS = {
  razorpay: { label: "Razorpay", fields: [{ key: "keyId", label: "Key ID", secret: false, hint: "Starts with rzp_test_ or rzp_live_" }, { key: "keySecret", label: "Key secret", secret: true }, { key: "webhookSecret", label: "Webhook secret", secret: true, hint: "The secret you type when you add the webhook in the Razorpay dashboard" }] },
  cashfree: { label: "Cashfree", fields: [{ key: "appId", label: "Client ID (App ID)", secret: false }, { key: "secretKey", label: "Client secret", secret: true, hint: "Also used to sign Cashfree webhooks" }] },
  phonepe: { label: "PhonePe", fields: [{ key: "clientId", label: "Client ID", secret: false }, { key: "clientSecret", label: "Client secret", secret: true }, { key: "clientVersion", label: "Client version", secret: false, hint: "Usually 1" }, { key: "webhookUser", label: "Webhook username", secret: false }, { key: "webhookPass", label: "Webhook password", secret: true }] },
  simulator: { label: "Test simulator (development only)", fields: [] },
};
const hex = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");
const b64 = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("base64");
async function http(url, { method = "GET", headers = {}, body, ms = 12000 } = {}) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
  try { const r = await fetch(url, { method, headers, body, signal: ac.signal }), text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ } return { status: r.status, json, text }; }
  catch { return { status: 0, json: null, text: "" }; } finally { clearTimeout(t); }
}
const rupees = (paise) => Math.round(paise) / 100;
const fail = (what, r) => { throw new Error(`${what} failed (${r.status || "no response"}).`); };

/* ---------------- Razorpay ---------------- */
const rzAuth = (c) => ({ Authorization: "Basic " + Buffer.from(`${c.keyId}:${c.keySecret}`).toString("base64"), "Content-Type": "application/json" });
const razorpay = {
  async createOrder(c, o) {
    const r = await http("https://api.razorpay.com/v1/orders", { method: "POST", headers: rzAuth(c), body: JSON.stringify({ amount: o.amountPaise, currency: o.currency, receipt: o.receipt.slice(0, 40), notes: o.notes ?? {} }) });
    if (r.status !== 200 || !r.json?.id) fail("Razorpay order", r);
    return { gatewayOrderId: r.json.id, checkout: { type: "RAZORPAY", keyId: c.keyId, orderId: r.json.id, amount: o.amountPaise, currency: o.currency } };
  },
  /** Verifies the signature Razorpay Checkout returns: HMAC-SHA256(order_id|payment_id, key_secret). */
  verifyClient(c, { gatewayOrderId, payload }) { const p = payload ?? {}; return typeof p.razorpay_payment_id === "string" && typeof p.razorpay_signature === "string" && p.razorpay_order_id === gatewayOrderId && safeEqual(hex(c.keySecret, `${gatewayOrderId}|${p.razorpay_payment_id}`), p.razorpay_signature); },
  async fetchStatus(c, { gatewayOrderId }) {
    const r = await http(`https://api.razorpay.com/v1/orders/${encodeURIComponent(gatewayOrderId)}/payments`, { headers: rzAuth(c) }); if (r.status !== 200) fail("Razorpay status", r);
    const ok = (r.json?.items ?? []).find((p) => p.status === "captured"); return ok ? { status: "PAID", paymentId: ok.id, amountPaise: ok.amount } : { status: "PENDING" };
  },
  verifyWebhook(c, raw, h) {
    const sig = h["x-razorpay-signature"]; if (!sig || !c.webhookSecret || !safeEqual(hex(c.webhookSecret, raw), sig)) return { ok: false };
    let j; try { j = JSON.parse(raw); } catch { return { ok: false }; } const pay = j.payload?.payment?.entity, id = h["x-razorpay-event-id"] || `${j.event}:${pay?.id}`;
    const kind = j.event === "payment.captured" || j.event === "order.paid" ? "PAID" : j.event === "payment.failed" ? "ATTEMPT_FAILED" : j.event?.startsWith("refund.") ? "REFUND" : "IGNORED";
    return { ok: true, event: { id, kind, gatewayOrderId: pay?.order_id ?? j.payload?.order?.entity?.id, paymentId: pay?.id, amountPaise: pay?.amount } };
  },
  async refund(c, { paymentId, amountPaise, refundId, reason }) {
    const r = await http(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`, { method: "POST", headers: { ...rzAuth(c), "X-Refund-Idempotency": refundId }, body: JSON.stringify({ amount: amountPaise, speed: "normal", notes: { reason: String(reason ?? "").slice(0, 200) }, receipt: refundId.slice(0, 40) }) });
    if (![200, 201].includes(r.status) || !r.json?.id) throw new Error(r.json?.error?.description ?? `Razorpay refund failed (${r.status || "no response"}).`); return { gatewayRefundId: r.json.id, status: r.json.status === "processed" ? "PROCESSED" : "PENDING" };
  },
  async test(c) { const r = await http("https://api.razorpay.com/v1/payments?count=1", { headers: rzAuth(c) }); return r.status === 200 ? { ok: true, message: "Connected to Razorpay." } : r.status === 401 ? { ok: false, message: "Razorpay rejected the Key ID or secret." } : { ok: false, message: "Couldn’t reach Razorpay from this server." }; },
};

/* ---------------- Cashfree (API version 2023-08-01) ---------------- */
const cfBase = (mode) => (mode === "live" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg");
const cfHead = (c) => ({ "x-client-id": c.appId, "x-client-secret": c.secretKey, "x-api-version": "2023-08-01", "Content-Type": "application/json" });
const cashfree = {
  async createOrder(c, o) {
    const r = await http(`${cfBase(o.mode)}/orders`, { method: "POST", headers: cfHead(c), body: JSON.stringify({ order_id: o.receipt, order_amount: rupees(o.amountPaise), order_currency: o.currency, customer_details: { customer_id: o.customer.id, customer_phone: o.customer.phone, customer_name: o.customer.name }, order_meta: { return_url: o.returnUrl }, order_note: "Restaurant order" }) });
    if (![200, 201].includes(r.status) || !r.json?.payment_session_id) throw new Error(r.json?.message ?? `Cashfree order failed (${r.status || "no response"}).`);
    return { gatewayOrderId: r.json.order_id, checkout: { type: "CASHFREE", paymentSessionId: r.json.payment_session_id, mode: o.mode === "live" ? "production" : "sandbox" } };
  },
  verifyClient() { return true; }, // Cashfree returns no client signature: truth comes from fetchStatus (server-to-server)
  async fetchStatus(c, { gatewayOrderId, mode }) {
    const r = await http(`${cfBase(mode)}/orders/${encodeURIComponent(gatewayOrderId)}/payments`, { headers: cfHead(c) }); if (r.status !== 200) fail("Cashfree status", r);
    const ok = (Array.isArray(r.json) ? r.json : []).find((p) => p.payment_status === "SUCCESS"); return ok ? { status: "PAID", paymentId: String(ok.cf_payment_id), amountPaise: Math.round(Number(ok.payment_amount) * 100) } : { status: "PENDING" };
  },
  verifyWebhook(c, raw, h) {
    const sig = h["x-webhook-signature"], ts = h["x-webhook-timestamp"]; if (!sig || !ts || !c.secretKey || !safeEqual(b64(c.secretKey, ts + raw), sig)) return { ok: false };
    let j; try { j = JSON.parse(raw); } catch { return { ok: false }; } const pay = j.data?.payment, order = j.data?.order;
    const kind = j.type === "PAYMENT_SUCCESS_WEBHOOK" ? "PAID" : j.type === "PAYMENT_FAILED_WEBHOOK" ? "ATTEMPT_FAILED" : j.type?.includes("REFUND") ? "REFUND" : "IGNORED";
    return { ok: true, event: { id: `${j.type}:${pay?.cf_payment_id ?? order?.order_id}:${ts}`, kind, gatewayOrderId: order?.order_id, paymentId: pay?.cf_payment_id ? String(pay.cf_payment_id) : undefined, amountPaise: pay?.payment_amount ? Math.round(Number(pay.payment_amount) * 100) : undefined } };
  },
  async refund(c, { gatewayOrderId, amountPaise, refundId, reason, mode }) {
    const r = await http(`${cfBase(mode)}/orders/${encodeURIComponent(gatewayOrderId)}/refunds`, { method: "POST", headers: cfHead(c), body: JSON.stringify({ refund_amount: rupees(amountPaise), refund_id: refundId.slice(0, 40), refund_note: String(reason ?? "").slice(0, 100) }) });
    if (![200, 201].includes(r.status) || !r.json?.cf_refund_id) throw new Error(r.json?.message ?? `Cashfree refund failed (${r.status || "no response"}).`); return { gatewayRefundId: String(r.json.cf_refund_id), status: r.json.refund_status === "SUCCESS" ? "PROCESSED" : "PENDING" };
  },
  async test(c, mode) { const r = await http(`${cfBase(mode)}/orders/fudoo_connection_test`, { headers: cfHead(c) }); return r.status === 404 || r.status === 200 ? { ok: true, message: `Connected to Cashfree (${mode === "live" ? "production" : "sandbox"}).` } : r.status === 401 || r.status === 403 ? { ok: false, message: "Cashfree rejected the Client ID or secret (check test vs live)." } : { ok: false, message: "Couldn’t reach Cashfree from this server." }; },
};

/* ---------------- PhonePe (Standard Checkout, OAuth) ---------------- */
const ppUrls = (mode) => mode === "live" ? { auth: "https://api.phonepe.com/apis/identity-manager/v1/oauth/token", pg: "https://api.phonepe.com/apis/pg" } : { auth: "https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token", pg: "https://api-preprod.phonepe.com/apis/pg-sandbox" };
const ppTokens = new Map();
async function ppToken(c, mode) {
  const k = `${mode}:${c.clientId}`, hit = ppTokens.get(k); if (hit && hit.exp > Date.now() + 60000) return hit.token;
  const r = await http(ppUrls(mode).auth, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: c.clientId, client_version: c.clientVersion || "1", client_secret: c.clientSecret, grant_type: "client_credentials" }).toString() });
  if (r.status !== 200 || !r.json?.access_token) fail("PhonePe sign-in", r); ppTokens.set(k, { token: r.json.access_token, exp: (r.json.expires_at ?? Date.now() / 1000 + 600) * 1000 }); return r.json.access_token;
}
const ppHead = async (c, mode) => ({ Authorization: `O-Bearer ${await ppToken(c, mode)}`, "Content-Type": "application/json" });
const phonepe = {
  async createOrder(c, o) {
    const r = await http(`${ppUrls(o.mode).pg}/checkout/v2/pay`, { method: "POST", headers: await ppHead(c, o.mode), body: JSON.stringify({ merchantOrderId: o.receipt, amount: o.amountPaise, expireAfter: 1200, paymentFlow: { type: "PG_CHECKOUT", message: "Restaurant order", merchantUrls: { redirectUrl: o.returnUrl } } }) });
    if (r.status !== 200 || !r.json?.redirectUrl) throw new Error(r.json?.message ?? `PhonePe order failed (${r.status || "no response"}).`); return { gatewayOrderId: o.receipt, checkout: { type: "PHONEPE", redirectUrl: r.json.redirectUrl } };
  },
  verifyClient() { return true; },
  async fetchStatus(c, { gatewayOrderId, mode }) {
    const r = await http(`${ppUrls(mode).pg}/checkout/v2/order/${encodeURIComponent(gatewayOrderId)}/status`, { headers: await ppHead(c, mode) }); if (r.status !== 200) fail("PhonePe status", r);
    if (r.json?.state === "COMPLETED") return { status: "PAID", paymentId: r.json.paymentDetails?.[0]?.transactionId ?? gatewayOrderId, amountPaise: r.json.amount }; return { status: r.json?.state === "FAILED" ? "FAILED" : "PENDING" };
  },
  verifyWebhook(c, raw, h) {
    const want = crypto.createHash("sha256").update(`${c.webhookUser}:${c.webhookPass}`).digest("hex"), got = String(h["authorization"] ?? "").replace(/^sha256[ (]*/i, "").replace(/\)$/, "").toLowerCase();
    if (!c.webhookUser || !c.webhookPass || !safeEqual(want, got)) return { ok: false }; let j; try { j = JSON.parse(raw); } catch { return { ok: false }; } const p = j.payload ?? {};
    const kind = j.event === "checkout.order.completed" ? "PAID" : j.event === "checkout.order.failed" ? "FAILED" : j.event?.includes("refund") ? "REFUND" : "IGNORED";
    return { ok: true, event: { id: `${j.event}:${p.merchantOrderId}`, kind, gatewayOrderId: p.merchantOrderId, paymentId: p.paymentDetails?.[0]?.transactionId, amountPaise: p.amount } };
  },
  async refund(c, { gatewayOrderId, amountPaise, refundId, mode }) {
    const r = await http(`${ppUrls(mode).pg}/payments/v2/refund`, { method: "POST", headers: await ppHead(c, mode), body: JSON.stringify({ merchantRefundId: refundId, originalMerchantOrderId: gatewayOrderId, amount: amountPaise }) });
    if (r.status !== 200 || !r.json?.refundId) throw new Error(r.json?.message ?? `PhonePe refund failed (${r.status || "no response"}).`); return { gatewayRefundId: r.json.refundId, status: r.json.state === "COMPLETED" ? "PROCESSED" : "PENDING" };
  },
  async test(c, mode) { try { await ppToken(c, mode); return { ok: true, message: `Connected to PhonePe (${mode === "live" ? "production" : "sandbox"}).` }; } catch { return { ok: false, message: "PhonePe rejected the client ID/secret or couldn’t be reached." }; } },
};

/* ---------------- Simulator (development only; same flow, no money) ---------------- */
const sim = new Map(), simSecret = crypto.randomBytes(32).toString("hex");
export const simulator = {
  async createOrder(_c, o) { sim.set(o.receipt, { state: "PENDING", amountPaise: o.amountPaise }); return { gatewayOrderId: o.receipt, checkout: { type: "SIMULATOR", amountPaise: o.amountPaise } }; },
  verifyClient() { return true; },
  async fetchStatus(_c, { gatewayOrderId }) { const s = sim.get(gatewayOrderId); return s?.state === "PAID" ? { status: "PAID", paymentId: "simpay_" + gatewayOrderId.slice(-8), amountPaise: s.amountPaise } : { status: s?.state === "FAILED" ? "FAILED" : "PENDING" }; },
  /** Produces a signed event exactly as a gateway would send it, so the simulator exercises the real webhook path. */
  signedEvent(gatewayOrderId, outcome) { const s = sim.get(gatewayOrderId); if (!s) return null; s.state = outcome === "SUCCESS" ? "PAID" : "FAILED"; const raw = JSON.stringify({ event: outcome === "SUCCESS" ? "payment.captured" : "checkout.order.failed", orderId: gatewayOrderId, paymentId: "simpay_" + gatewayOrderId.slice(-8), amountPaise: s.amountPaise, nonce: crypto.randomBytes(6).toString("hex") }); return { raw, headers: { "x-sim-signature": hex(simSecret, raw) } }; },
  verifyWebhook(_c, raw, h) { if (!h["x-sim-signature"] || !safeEqual(hex(simSecret, raw), h["x-sim-signature"])) return { ok: false }; const j = JSON.parse(raw); return { ok: true, event: { id: `${j.event}:${j.orderId}:${j.nonce}`, kind: j.event === "payment.captured" ? "PAID" : "FAILED", gatewayOrderId: j.orderId, paymentId: j.paymentId, amountPaise: j.amountPaise } }; },
  async refund(_c, { refundId }) { return { gatewayRefundId: "simref_" + refundId.slice(-8), status: "PROCESSED" }; },
  async test() { return { ok: true, message: "Simulator ready. No real money moves." }; },
};
export const gateways = { razorpay, cashfree, phonepe, simulator };
export const requiredFields = (provider) => (PROVIDERS[provider]?.fields ?? []).filter((f) => f.key !== "clientVersion").map((f) => f.key);
