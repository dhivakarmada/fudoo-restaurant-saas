"use client";
import { useEffect, useState } from "react";
import { Skeleton } from "@repo/ui";
import { api } from "@repo/live";
import { useCart } from "@/lib/cart";

/** The gateway sends the guest back here after the hosted payment page (PhonePe). We confirm the payment server-to-server, then return to the order. */
export default function PayReturn() {
  const [msg, setMsg] = useState("Confirming your payment…");
  useEffect(() => { void (async () => {
    let p: { orderId?: string; k?: string; token?: string; slug?: string; back?: string; takeaway?: boolean } = {}; try { p = JSON.parse(sessionStorage.getItem("fudoo-pay") ?? "{}"); } catch { /* ignore */ }
    if (!p.orderId) { window.location.replace("/"); return; }
    let status = "CREATED"; for (let i = 0; i < 6 && status === "CREATED"; i++) { const r = await api<{ status: string }>("/api/payments/verify", { orderId: p.orderId, k: p.k, token: p.token, payload: {} }); if (r.ok) status = r.data.status; if (status === "CREATED") await new Promise((res) => setTimeout(res, 2000)); }
    await useCart.persist.rehydrate();
    if (status === "PAID" || status === "CREATED") { useCart.getState().clear(); if (p.takeaway && p.k && p.slug) useCart.getState().remember({ id: p.orderId, k: p.k, slug: p.slug }); sessionStorage.removeItem("fudoo-pay"); window.location.replace(`${p.back?.split("?")[0] ?? "/"}?view=orders`); return; }
    setMsg("The payment didn’t go through. Your cart is saved: you can try again."); sessionStorage.removeItem("fudoo-pay"); setTimeout(() => window.location.replace(p.back ?? "/"), 2500);
  })(); }, []);
  return <main className="mx-auto max-w-md space-y-3 p-8 text-center"><Skeleton className="h-16" /><p role="status" className="text-ink-2">{msg}</p></main>;
}
