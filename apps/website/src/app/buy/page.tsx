"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, Lock } from "lucide-react";
import type { Plan } from "@repo/types";
import { Button, Dialog, Skeleton, TextField, cn } from "@repo/ui";
import { PlatformBanner, PlatformMark, api, homeUrl } from "@repo/live";
import { money } from "@/lib/links";
import { runCheckout, type Checkout } from "@/lib/checkout";

const FEATURE_LABEL: Record<string, string> = { inventory: "Inventory & recipes", waiterApp: "Waiter app & accounts", onlinePayments: "Online payments for your guests", advancedReports: "Advanced reports", customBranding: "White-label (no “Powered by”)" };
const lim = (n: number) => (n >= 999 ? "Unlimited" : String(n));
interface Started { paid: boolean; paymentId?: string; provider?: string; amount?: number; checkout?: Checkout; home?: string }

function Flow() {
  const q = useSearchParams(), [plans, setPlans] = useState<Plan[] | null>(null), [planId, setPlanId] = useState(q.get("plan") ?? ""), [mode, setMode] = useState<"TRIAL" | "BUY">(q.get("mode") === "buy" ? "BUY" : "TRIAL"), [gw, setGw] = useState<{ enabled: boolean; provider: string | null } | null>(null);
  const [f, setF] = useState({ name: "", city: "", ownerName: "", email: "", phone: "", password: "", password2: "" }), [errs, setErrs] = useState<Record<string, string>>({}), [step, setStep] = useState(1);
  const [code, setCode] = useState(""), [cp, setCp] = useState<{ code: string; discount: number; final: number } | null>(null), [cpErr, setCpErr] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const [sim, setSim] = useState<{ paymentId: string; amount: number } | null>(null), [done, setDone] = useState<"trial" | "paid" | null>(null);
  useEffect(() => { void (async () => { const [p, g] = await Promise.all([api<Plan[]>("/api/public/plans"), api<{ enabled: boolean; provider: string | null }>("/api/public/gateway")]); if (p.ok) { setPlans(p.data); if (!p.data.some((x) => x.id === planId)) setPlanId(p.data.find((x) => x.highlight)?.id ?? p.data[0]?.id ?? ""); } if (g.ok) setGw(g.data); })(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const plan = plans?.find((p) => p.id === planId), canBuy = !!gw?.enabled, set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { if (gw && !gw.enabled && mode === "BUY") setMode("TRIAL"); }, [gw, mode]);
  const next = () => {
    const e: Record<string, string> = {};
    if (f.name.trim().length < 2) e.name = "Enter your restaurant’s name."; if (f.city.trim().length < 2) e.city = "Enter the city."; if (f.ownerName.trim().length < 2) e.ownerName = "Enter your name.";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) e.email = "Enter a valid email."; if (f.phone.replace(/\D/g, "").length < 10) e.phone = "Enter a 10-digit mobile number.";
    if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = "Use at least 8 characters with letters and numbers."; if (f.password2 !== f.password) e.password2 = "The passwords don’t match.";
    setErrs(e); if (!Object.keys(e).length) setStep(2);
  };
  const applyCoupon = async () => { setCpErr(""); setCp(null); const r = await api<{ code: string; discount: number; final: number }>("/api/public/coupon", { planId, code }); if (r.ok) setCp(r.data); else setCpErr(r.message); };
  const verify = async (paymentId: string, payload: unknown) => { const r = await api<{ paid: boolean }>("/api/public/checkout/verify", { paymentId, payload }); if (!r.ok) { setErr(r.message); return; } if (r.data.paid) setDone("paid"); else setErr("We haven’t received the payment yet. If money was deducted it will activate automatically within a few minutes."); };
  const submit = async () => {
    setBusy(true); setErr("");
    const r = await api<Started>("/api/public/signup", { planId, mode, coupon: mode === "BUY" ? cp?.code : undefined, name: f.name, ownerName: f.ownerName, email: f.email, phone: f.phone, city: f.city, password: f.password });
    if (!r.ok) { setBusy(false); setErr(r.message); return; }
    if (r.data.paid) { setBusy(false); setDone("trial"); return; }
    const { paymentId, checkout } = r.data; if (!paymentId || !checkout) { setBusy(false); setErr("Couldn’t start the payment."); return; }
    try {
      if (checkout.type === "SIMULATOR") setSim({ paymentId, amount: r.data.amount ?? 0 });
      else { sessionStorage.setItem("fudoo-sub", JSON.stringify({ paymentId })); const out = await runCheckout(checkout, "fudoo"); if ("payload" in out) await verify(paymentId, out.payload); else if ("cancelled" in out) setErr("Payment cancelled. Your details are saved: try again whenever you’re ready."); }
    } catch (e) { setErr(e instanceof Error ? e.message : "The payment window failed."); }
    setBusy(false);
  };
  const simulate = async (outcome: "SUCCESS" | "FAIL") => { if (!sim) return; const r = await api<{ paid: boolean }>("/api/public/checkout/simulator", { paymentId: sim.paymentId, outcome }); setSim(null); if (r.ok && r.data.paid) setDone("paid"); else setErr("The test payment failed. Try again."); };
  const price = plan ? (mode === "BUY" ? (cp?.final ?? plan.price) : 0) : 0;
  if (done) return (
    <div className="mx-auto max-w-xl space-y-4 px-5 py-16"><PlatformMark className="mb-4 text-xl" />
      <div className="rounded-card border border-ok bg-ok-bg p-5 text-ok"><p className="flex items-center gap-2 text-lg font-bold"><Check aria-hidden />{done === "paid" ? "Payment received. Your workspace is ready." : "Your free trial has started."}</p><p>{plan?.name} plan{done === "trial" ? ` · ${plan?.trialDays}-day free trial` : ""}</p></div>
      <section className="rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">{done === "trial" ? "You’re signed in" : "Sign in to open it"}</h2><p className="mt-1 text-ink-2">{done === "trial" ? "Open your dashboard to add your menu, tables and team." : `Use ${f.email} and the password you just chose.`}</p>
        <a href={done === "trial" ? homeUrl("admin") : "/login"} className="mt-4 inline-flex h-11 items-center rounded-full bg-accent px-6 font-semibold text-accent-ink">{done === "trial" ? "Open my dashboard" : "Sign in"}</a></section>
      <section className="rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">Next steps</h2><ol className="mt-2 list-decimal space-y-1 pl-5 text-ink-2"><li>Add your branch address, categories and dishes.</li><li>Add tables and print their QR codes.</li><li>Invite your team. They’ll get temporary passwords.</li><li>Create your recovery key in Security so you can always get back in.</li></ol></section>
    </div>);
  return (
    <div className="min-h-screen bg-bg"><PlatformBanner />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5"><PlatformMark className="text-xl" /><Link href="/" className="flex items-center gap-1 text-[13px] font-semibold text-ink-2"><ArrowLeft size={14} aria-hidden />Back to site</Link></header>
      <div className="mx-auto grid max-w-5xl gap-8 px-5 pb-16 lg:grid-cols-[1.2fr_1fr]">
        <main>
          <h1 className="font-display text-4xl font-semibold">{mode === "TRIAL" ? "Start your free trial" : `Buy ${plan?.name ?? "a plan"}`}</h1><p className="mb-6 mt-1 text-ink-2">Step {step} of 2 · {step === 1 ? "About you and your restaurant" : "Review"}</p>
          {plans === null ? <Skeleton className="h-64" /> : step === 1 ? (
            <form className="space-y-4 rounded-card border border-line bg-surface p-5" onSubmit={(e) => { e.preventDefault(); next(); }}>
              <div className="grid gap-4 sm:grid-cols-2"><TextField label="Restaurant name" value={f.name} onChange={(e) => set("name", e.target.value)} error={errs.name} /><TextField label="City" value={f.city} onChange={(e) => set("city", e.target.value)} error={errs.city} /></div>
              <div className="grid gap-4 sm:grid-cols-2"><TextField label="Your name" autoComplete="name" value={f.ownerName} onChange={(e) => set("ownerName", e.target.value)} error={errs.ownerName} /><TextField label="Mobile number" type="tel" autoComplete="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} error={errs.phone} hint="Used only to recover your password." /></div>
              <TextField label="Email (your sign-in)" type="email" autoComplete="username" value={f.email} onChange={(e) => set("email", e.target.value)} error={errs.email} />
              <div className="grid gap-4 sm:grid-cols-2"><TextField label="Choose a password" type="password" autoComplete="new-password" value={f.password} onChange={(e) => set("password", e.target.value)} error={errs.password} /><TextField label="Repeat password" type="password" autoComplete="new-password" value={f.password2} onChange={(e) => set("password2", e.target.value)} error={errs.password2} /></div>
              <Button variant="primary" type="submit" className="h-12 w-full justify-center">Continue</Button></form>
          ) : (
            <div className="space-y-4 rounded-card border border-line bg-surface p-5">
              <div className="flex gap-2" role="tablist" aria-label="How to start">{([["TRIAL", `Free ${plan?.trialDays}-day trial`], ["BUY", "Buy now"]] as const).map(([id, l]) => <button key={id} role="tab" aria-selected={mode === id} disabled={id === "BUY" && !canBuy} onClick={() => setMode(id)} className={cn("flex-1 rounded-field border px-3 py-2.5 text-[13px] font-semibold disabled:opacity-50", mode === id ? "border-accent bg-accent text-accent-ink" : "border-line")}>{l}</button>)}</div>
              {!canBuy && <p className="rounded-field bg-surface-2 p-3 text-[13px] text-ink-2">Online purchase isn’t switched on yet. Start the free trial now; you can subscribe from your dashboard later.</p>}
              <dl className="grid grid-cols-2 gap-3 text-[13px]">{[["Restaurant", f.name], ["Owner", f.ownerName], ["Email", f.email], ["City", f.city]].map(([k, v]) => <div key={k}><dt className="text-ink-2">{k}</dt><dd className="break-words font-semibold">{v}</dd></div>)}</dl>
              {mode === "BUY" && <div><div className="flex gap-2"><div className="flex-1"><TextField label="Coupon code" optional value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} error={cpErr} /></div><Button className="mt-6 h-11" onClick={applyCoupon} disabled={!code}>Apply</Button></div>{cp && <p role="status" className="mt-1 text-ok">{cp.code} applied: −{money(cp.discount)}</p>}</div>}
              {err && <p role="alert" className="rounded-field bg-bad-bg p-3 text-bad">{err}</p>}
              <div className="flex gap-2"><Button onClick={() => setStep(1)}>Back</Button><Button variant="primary" className="h-12 flex-1 justify-center" disabled={busy || !plan} onClick={submit}>{busy ? "Please wait…" : mode === "TRIAL" ? "Start free trial" : price === 0 ? "Activate" : `Pay ${money(price)}`}</Button></div>
              <p className="flex items-center gap-1.5 text-xs text-ink-2"><Lock size={12} aria-hidden />{mode === "BUY" ? "Payments are processed by our payment gateway. We never see or store your card details." : "No card needed. You can subscribe any time."}</p>
            </div>)}
        </main>
        <aside>
          <p className="mb-2 text-[13px] font-semibold text-ink-2">Choose a plan</p>
          <div className="space-y-2">{plans?.map((p) => <button key={p.id} onClick={() => { setPlanId(p.id); setCp(null); }} aria-pressed={p.id === planId} className={cn("w-full rounded-card border p-4 text-left", p.id === planId ? "border-accent bg-accent-soft" : "border-line bg-surface")}><span className="flex items-baseline justify-between"><b>{p.name}</b><span className="font-semibold">{money(p.price)}<span className="text-xs font-normal text-ink-2"> /{p.cycleDays === 30 ? "mo" : `${p.cycleDays}d`}</span></span></span><span className="text-[13px] text-ink-2">{p.tagline}</span></button>)}</div>
          {plan && <section className="mt-4 rounded-card border border-line bg-surface p-4"><h2 className="font-semibold">{plan.name} includes</h2><ul className="mt-2 space-y-1.5 text-[13px]">{[`${lim(plan.branches)} branch${plan.branches === 1 ? "" : "es"}, each with its own menu`, `${lim(plan.staff)} staff accounts`, `${lim(plan.tables)} tables with QR + PDF`, `${lim(plan.products)} dishes with photos`, ...Object.entries(plan.features).filter(([, v]) => v).map(([k]) => FEATURE_LABEL[k] ?? k)].map((x) => <li key={x} className="flex gap-2"><Check size={14} className="mt-0.5 flex-none text-ok" aria-hidden />{x}</li>)}</ul></section>}
        </aside>
      </div>
      <Dialog open={!!sim} onClose={() => setSim(null)} title="Test payment (no real money)" footer={<><Button onClick={() => void simulate("FAIL")}>Fail the payment</Button><Button variant="primary" onClick={() => void simulate("SUCCESS")}>Pay {money(sim?.amount ?? 0)}</Button></>}>
        <p className="text-ink-2">The platform’s payment gateway is set to the development simulator. This exercises the real order, signed-webhook and activation flow without moving money.</p>
      </Dialog>
    </div>
  );
}
export default function BuyPage() { return <Suspense fallback={<div className="p-12"><Skeleton className="h-64" /></div>}><Flow /></Suspense>; }
