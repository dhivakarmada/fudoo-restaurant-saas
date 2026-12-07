"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Skeleton } from "@repo/ui";
import { PlatformMark, api } from "@repo/live";

/** Where the gateway sends the buyer back to (PhonePe redirect flow). We confirm the payment server-to-server before activating anything. */
export default function ReturnPage() {
  const [state, setState] = useState<"checking" | "paid" | "pending" | "missing">("checking");
  useEffect(() => { void (async () => {
    let id = ""; try { id = (JSON.parse(sessionStorage.getItem("fudoo-sub") ?? "{}") as { paymentId?: string }).paymentId ?? ""; } catch { /* ignore */ } if (!id) return setState("missing");
    for (let i = 0; i < 6; i++) { const r = await api<{ paid: boolean }>("/api/public/checkout/verify", { paymentId: id, payload: {} }); if (r.ok && r.data.paid) { sessionStorage.removeItem("fudoo-sub"); return setState("paid"); } await new Promise((res) => setTimeout(res, 2500)); }
    setState("pending");
  })(); }, []);
  return (
    <div className="mx-auto max-w-md space-y-4 px-5 py-20 text-center"><PlatformMark className="mx-auto text-xl" />
      {state === "checking" ? <><Skeleton className="h-20" /><p className="text-ink-2">Confirming your payment…</p></> : state === "paid" ? <><p role="status" className="rounded-card bg-ok-bg p-5 text-lg font-bold text-ok">Payment received. Your workspace is ready.</p><Link href="/login" className="inline-flex h-11 items-center rounded-full bg-accent px-6 font-semibold text-accent-ink">Sign in</Link></>
        : state === "pending" ? <><p className="rounded-card bg-warn-bg p-5 text-warn">We haven’t received confirmation yet. If money was deducted, your workspace activates automatically within a few minutes. You can sign in then.</p><Link href="/login" className="font-semibold text-accent">Go to sign in</Link></>
        : <><p className="text-ink-2">Nothing to confirm here.</p><Link href="/" className="font-semibold text-accent">Back to the site</Link></>}
    </div>
  );
}
