"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BellRing, Check, ChefHat, ClipboardCheck, Images, Plus, QrCode, ShieldCheck, Split, Store, Users } from "lucide-react";
import type { Plan } from "@repo/types";
import { PlatformBanner, PlatformMark, api, usePlatform } from "@repo/live";
import { Reveal } from "@/components/reveal";
import { Flow } from "@/components/flow";
import { Tour } from "@/components/tour";
import { money } from "@/lib/links";

const FEATURE_LABEL: Record<string, string> = { inventory: "Inventory & recipes", waiterApp: "Waiter app & shifts", onlinePayments: "Online payments", advancedReports: "Advanced reports", customBranding: "White-label (no “Powered by”)" };
const lim = (n: number) => (n >= 999 ? "Unlimited" : String(n));
const BENTO = [
  { icon: QrCode, t: "A QR for every table", d: "Generate it, download a clean one-page PDF, print. Revoke or replace any time and the old print stops working.", span: "lg:col-span-2" },
  { icon: BellRing, t: "Alerts that don’t get lost", d: "Every alert waits for a “Got it”, repeats, and escalates to the manager if nobody responds.", span: "" },
  { icon: Users, t: "Shifts and fair assignment", d: "Waiters start a shift to receive work. Orders go to the right waiter for the table, then the least busy.", span: "" },
  { icon: Split, t: "Bills that add up", d: "All orders from a table in one bill: tax by slab, service charge, round-off, split payments. Calculated on the server.", span: "lg:col-span-2" },
  { icon: Store, t: "Every branch, its own menu", d: "Owners see combined and per-branch numbers. Managers run only their branch, with their own menu and prices.", span: "lg:col-span-2" },
  { icon: Images, t: "Menus with real photos", d: "Upload a photo per dish. Sold-out and options update instantly for guests.", span: "" },
  { icon: ChefHat, t: "A kitchen screen chefs like", d: "Big tickets, stations, timers and a pleasant chime, in the layout your kitchen prefers.", span: "" },
];
const FAQ = [
  ["Do my guests need to install an app?", "No. They scan the table’s QR code and order from their phone’s browser."],
  ["What happens when two people at one table order?", "Their orders share one table session, are tracked together and billed together. Other tables can never see them."],
  ["Can each branch have a different menu and price?", "Yes. Menus, categories, kitchen stations and stock belong to a branch. You can copy a menu to a new branch in one click."],
  ["How are online payments handled?", "Both. Guests can pay at the counter (staff record cash, UPI or card, including splits) or online. For online payments each restaurant connects its own Razorpay, Cashfree or PhonePe account, so the money goes straight to their bank. fudoo never holds it."],
  ["Do you take a commission on orders?", "No. You pay a flat plan price. Your sales are yours."],
  ["What if the internet drops?", "Screens show a clear “reconnecting” state and refresh automatically. The server is the source of truth, so no order is ever created offline and nothing is lost."],
];
export default function Home() {
  const platform = usePlatform(), [plans, setPlans] = useState<Plan[] | null>(null);
  useEffect(() => { void (async () => { const r = await api<Plan[]>("/api/public/plans"); if (r.ok) setPlans(r.data); })(); }, []);
  return (
    <div className="relative min-h-screen overflow-x-clip bg-bg">
      <PlatformBanner />
      <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[560px] w-[560px] rounded-full bg-accent-soft opacity-80 blur-3xl anim-drift" /><div aria-hidden className="pointer-events-none absolute -left-40 top-[620px] h-[420px] w-[420px] rounded-full bg-accent-soft opacity-60 blur-3xl anim-drift" style={{ animationDelay: "-6s" }} />
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur"><div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5"><PlatformMark className="text-xl" />
        <nav className="ml-auto hidden items-center gap-7 text-[13px] font-semibold text-ink-2 md:flex"><a href="#tour" className="hover:text-ink">Product</a><a href="#features" className="hover:text-ink">Features</a><a href="#pricing" className="hover:text-ink">Pricing</a><a href="#faq" className="hover:text-ink">FAQ</a></nav>
        <Link href="/login" className="ml-auto text-[13px] font-semibold text-accent md:ml-0">Sign in</Link><Link href="/buy?mode=trial" className="rounded-full bg-accent px-4 py-2 text-[13px] font-semibold text-accent-ink transition-transform hover:-translate-y-0.5">Start free trial</Link></div></header>

      <section className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-16 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
        <div>
          <Reveal><p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-[13px] font-semibold text-accent"><span className="h-1.5 w-1.5 rounded-full bg-accent anim-ring" />The restaurant operating system</p></Reveal>
          <Reveal delay={80}><h1 className="font-display text-5xl font-semibold leading-[1.02] sm:text-7xl">Every table, kitchen and bill. <span className="text-accent">In sync.</span></h1></Reveal>
          <Reveal delay={160}><p className="mt-6 max-w-lg text-lg text-ink-2">Guests order from a QR. Chefs, the counter and waiters are alerted the instant something happens. Bills are exact. {platform.name} replaces the shouting, the scribbled tickets and the WhatsApp groups.</p></Reveal>
          <Reveal delay={240}><div className="mt-8 flex flex-wrap gap-3"><Link href="/buy?mode=trial" className="group inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 font-semibold text-accent-ink">Start free trial<ArrowRight size={18} className="transition-transform group-hover:translate-x-1" aria-hidden /></Link><a href="#tour" className="inline-flex h-12 items-center rounded-full border border-line bg-surface px-6 font-semibold transition-colors hover:bg-surface-2">See it in action</a></div><p className="mt-3 text-[13px] text-ink-2">No card needed · no commission on your orders</p></Reveal>
        </div>
        <Reveal delay={200}><div className="anim-floaty"><Flow /></div></Reveal>
      </section>

      <div aria-hidden className="overflow-hidden border-y border-line bg-surface py-4"><div className="anim-marquee flex w-max gap-10 whitespace-nowrap font-display text-2xl text-muted">{[...Array(2)].flatMap((_, k) => ["Restaurants", "Cafés", "Food courts", "Cloud kitchens", "Bakeries", "Multi-branch chains", "Dhabas", "Bars"].map((x) => <span key={x + k}>{x} <span className="mx-4 text-accent">•</span></span>))}</div></div>

      <section id="tour" className="mx-auto max-w-6xl px-5 py-24"><Reveal><p className="text-[13px] font-bold uppercase tracking-widest text-accent">One system, six screens</p><h2 className="mt-2 max-w-2xl font-display text-4xl font-semibold sm:text-5xl">Everyone sees exactly what they need.</h2></Reveal><div className="mt-12"><Reveal><Tour /></Reveal></div></section>

      <section id="features" className="border-y border-line bg-surface"><div className="mx-auto max-w-6xl px-5 py-24"><Reveal><p className="text-[13px] font-bold uppercase tracking-widest text-accent">Built for the floor</p><h2 className="mt-2 max-w-2xl font-display text-4xl font-semibold sm:text-5xl">The small things that stop a busy night going wrong.</h2></Reveal>
        <div className="mt-12 grid gap-4 lg:grid-cols-4">{BENTO.map((b, i) => <Reveal key={b.t} delay={(i % 3) * 80} className={b.span}><div className="group h-full rounded-[24px] border border-line bg-bg p-6 transition-all duration-300 hover:-translate-y-1 hover:border-accent hover:shadow-[0_20px_50px_-30px_rgba(82,99,74,.6)]"><span className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-accent-soft text-accent transition-transform duration-300 group-hover:rotate-6"><b.icon size={22} aria-hidden /></span><h3 className="text-card font-semibold">{b.t}</h3><p className="mt-1 text-ink-2">{b.d}</p></div></Reveal>)}</div></div></section>

      <section className="mx-auto max-w-6xl px-5 py-24"><Reveal><p className="text-[13px] font-bold uppercase tracking-widest text-accent">Live in an afternoon</p><h2 className="mt-2 font-display text-4xl font-semibold sm:text-5xl">Three steps.</h2></Reveal>
        <ol className="mt-12 grid gap-8 md:grid-cols-3">{[["Create your workspace", "Pick a plan or start a free trial. Your owner login is ready straight away."], ["Add menu, tables and QR codes", "Photos and options per dish. Generate each table’s QR and download it as a PDF."], ["Invite your team", "Managers, chefs, counter staff and waiters each get their own login and see only what they need."]].map(([t, d], i) => <li key={t}><Reveal delay={i * 120}><span className="font-display text-6xl text-accent/30">0{i + 1}</span><div className="mt-2 h-px origin-left bg-accent" /><h3 className="mt-4 text-card font-semibold">{t}</h3><p className="mt-1 text-ink-2">{d}</p></Reveal></li>)}</ol></section>

      <section className="border-y border-line bg-[#20221F] text-[#F5F5EF]"><div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 lg:grid-cols-[1fr_1.2fr]"><Reveal><ShieldCheck className="mb-4 text-[#8FA884]" size={32} aria-hidden /><h2 className="font-display text-4xl font-semibold sm:text-5xl">Trust, by design.</h2><p className="mt-4 max-w-md text-white/70">Money and access rules live on the server, never in the browser.</p></Reveal>
        <div className="grid gap-4 sm:grid-cols-2">{[["Prices are never trusted from the phone", "Totals, tax and discounts are recalculated on the server for every order."], ["Tables can’t see each other", "A table only ever sees its own session. QR codes are random, unguessable and revocable."], ["Roles are enforced", "Staff only reach their own branch and their own screen, whatever the browser says."], ["Every change is auditable", "Orders keep a status history. Platform and admin actions are logged."]].map(([t, d], i) => <Reveal key={t} delay={i * 80}><div className="h-full rounded-[22px] border border-white/10 bg-white/5 p-5"><ClipboardCheck size={18} className="mb-2 text-[#8FA884]" aria-hidden /><p className="font-semibold">{t}</p><p className="mt-1 text-[14px] text-white/65">{d}</p></div></Reveal>)}</div></div></section>

      <section id="pricing" className="mx-auto max-w-6xl px-5 py-24"><Reveal><p className="text-[13px] font-bold uppercase tracking-widest text-accent">Pricing</p><h2 className="mt-2 font-display text-4xl font-semibold sm:text-5xl">Simple, flat, honest.</h2><p className="mt-2 text-ink-2">No commission. Every plan starts with a free trial.</p></Reveal>
        <div className="mt-12 grid gap-6 md:grid-cols-3">{(plans ?? []).map((p, i) => (
          <Reveal key={p.id} delay={i * 100}><div className={`flex h-full flex-col rounded-[28px] border bg-surface p-7 transition-all duration-300 hover:-translate-y-1.5 ${p.highlight ? "border-accent shadow-[0_30px_70px_-40px_rgba(82,99,74,.7)]" : "border-line"}`}>
            {p.highlight && <span className="mb-3 w-fit rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-ink">Most popular</span>}<h3 className="text-section font-semibold">{p.name}</h3><p className="text-ink-2">{p.tagline}</p><p className="my-5 font-display text-5xl font-semibold">{money(p.price)}<span className="font-sans text-sm font-normal text-ink-2"> /{p.cycleDays === 30 ? "month" : `${p.cycleDays} days`}</span></p>
            <ul className="mb-6 flex-1 space-y-2.5">{[`${lim(p.branches)} branch${p.branches === 1 ? "" : "es"}, each with its own menu`, `${lim(p.staff)} staff accounts`, `${lim(p.tables)} tables with QR + PDF`, `${lim(p.products)} dishes with photos`, "Kitchen, counter and billing", ...Object.entries(p.features).filter(([, v]) => v).map(([k]) => FEATURE_LABEL[k] ?? k)].map((x) => <li key={x} className="flex gap-2.5"><Check size={16} className="mt-0.5 flex-none text-ok" aria-hidden />{x}</li>)}</ul>
            <Link href={`/buy?plan=${p.id}&mode=buy`} className={`flex h-12 items-center justify-center rounded-full font-semibold transition-transform hover:-translate-y-0.5 ${p.highlight ? "bg-accent text-accent-ink" : "border border-line bg-bg"}`}>Buy {p.name}</Link><Link href={`/buy?plan=${p.id}&mode=trial`} className="mt-3 text-center text-[13px] font-semibold text-accent hover:underline">or start a {p.trialDays}-day free trial</Link></div></Reveal>))}
          {plans === null && [0, 1, 2].map((i) => <div key={i} className="h-[460px] animate-pulse rounded-[28px] bg-surface-2" />)}</div>
        {plans?.length === 0 && <p className="mt-6 text-ink-2">Plans are being updated. Please check back shortly.</p>}</section>

      <section id="faq" className="border-t border-line bg-surface"><div className="mx-auto max-w-3xl px-5 py-24"><Reveal><h2 className="font-display text-4xl font-semibold sm:text-5xl">Questions, answered.</h2></Reveal>
        <div className="mt-10 divide-y divide-line border-y border-line">{FAQ.map(([q, a], i) => <Reveal key={q} delay={i * 40}><details className="group py-5"><summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-card font-semibold">{q}<Plus size={20} className="chev flex-none text-accent transition-transform duration-300" aria-hidden /></summary><p className="mt-3 max-w-2xl text-ink-2">{a}</p></details></Reveal>)}</div></div></section>

      <section className="relative overflow-hidden"><div aria-hidden className="absolute inset-0 bg-gradient-to-br from-accent to-[#2d3a28]" /><div aria-hidden className="absolute -right-20 -top-20 h-80 w-80 rounded-full bg-white/10 blur-3xl anim-drift" />
        <div className="relative mx-auto max-w-4xl px-5 py-24 text-center text-accent-ink"><Reveal><h2 className="font-display text-4xl font-semibold sm:text-6xl">Run tonight’s service on {platform.name}.</h2><p className="mx-auto mt-4 max-w-xl opacity-85">Start a free trial, add your menu and print your first table QR in under an hour.</p><Link href="/buy?mode=trial" className="mt-8 inline-flex h-14 items-center gap-2 rounded-full bg-white px-8 text-lg font-semibold text-[#2d3a28] transition-transform hover:-translate-y-1">Start free trial<ArrowRight size={20} aria-hidden /></Link></Reveal></div></section>
      <footer className="border-t border-line"><div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-8 text-ink-2"><PlatformMark /><p>Questions? <a className="font-semibold text-accent" href={`mailto:${platform.supportEmail}`}>{platform.supportEmail || "Contact us"}</a></p></div></footer>
    </div>
  );
}
