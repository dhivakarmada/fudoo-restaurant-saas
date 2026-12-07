/** Opens the gateway's hosted checkout for a payment we've already created on the server. Resolves with the data the server needs to verify it. */
export type Checkout = { type: "RAZORPAY"; keyId: string; orderId: string; amount: number; currency: string } | { type: "CASHFREE"; paymentSessionId: string; mode: "sandbox" | "production" } | { type: "PHONEPE"; redirectUrl: string } | { type: "SIMULATOR"; amountPaise: number };
const loaded = new Map<string, Promise<void>>();
export function loadScript(src: string) {
  if (!loaded.has(src)) loaded.set(src, new Promise((resolve, reject) => { const s = document.createElement("script"); s.src = src; s.async = true; s.onload = () => resolve(); s.onerror = () => { loaded.delete(src); reject(new Error("Couldn’t load the payment window. Check your connection.")); }; document.head.appendChild(s); }));
  return loaded.get(src)!;
}
declare global { interface Window { Razorpay?: new (o: unknown) => { open: () => void; on: (e: string, cb: () => void) => void }; Cashfree?: (o: { mode: string }) => { checkout: (o: unknown) => Promise<unknown> } } }
/** payload is sent to /verify (empty for gateways that confirm server-side). `redirected` means the browser is leaving for the gateway's page. */
export async function runCheckout(c: Exclude<Checkout, { type: "SIMULATOR" }>, name: string): Promise<{ payload: unknown } | { redirected: true } | { cancelled: true }> {
  if (c.type === "PHONEPE") { window.location.assign(c.redirectUrl); return { redirected: true }; }
  if (c.type === "RAZORPAY") {
    await loadScript("https://checkout.razorpay.com/v1/checkout.js"); const R = window.Razorpay; if (!R) throw new Error("The payment window didn’t load.");
    return new Promise((resolve) => { const rz = new R({ key: c.keyId, order_id: c.orderId, amount: c.amount, currency: c.currency, name, handler: (r: unknown) => resolve({ payload: r }), modal: { ondismiss: () => resolve({ cancelled: true }) } }); rz.open(); });
  }
  await loadScript("https://sdk.cashfree.com/js/v3/cashfree.js"); if (!window.Cashfree) throw new Error("The payment window didn’t load.");
  await window.Cashfree({ mode: c.mode }).checkout({ paymentSessionId: c.paymentSessionId, redirectTarget: "_modal" }); return { payload: {} };
}
