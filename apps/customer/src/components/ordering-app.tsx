"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChefHat, Clock, Minus, Phone, Plus, Search, ShoppingBag, Sparkles, Trash2, X } from "lucide-react";
import type { LiveOrder, Menu, MenuItem, PublicTable, Quote, Storefront } from "@repo/types";
import { Button, ConnectionStatus, Dialog, EmptyState, ErrorState, Skeleton, TextAreaField, TextField, cn, themeVars } from "@repo/ui";
import { PlatformBanner, api, useOrderStream, useTableSession } from "@repo/live";
import { useCart } from "@/lib/cart";
import { FoodArt } from "./food-art";
import { runCheckout, type Checkout } from "@/lib/checkout";

const money = (n: number) => "₹" + n.toLocaleString("en-IN");
type View = "menu" | "cart" | "checkout" | "track";


function FoodDot({ f }: { f: MenuItem["food"] }) {
  const c = f === "VEG" ? ["border-ok", "bg-ok"] : f === "EGG" ? ["border-warn", "bg-warn"] : ["border-bad", "bg-bad"];
  return <span role="img" aria-label={f === "VEG" ? "Vegetarian" : f === "EGG" ? "Contains egg" : "Non-vegetarian"} className={cn("inline-grid h-4 w-4 flex-none place-items-center rounded-[3px] border-2 bg-white", c[0])}><span className={cn("h-1.5 w-1.5 r-btn", c[1])} /></span>;
}
function DishImage({ item, cat, className }: { item: { name: string; imageUrl: string }; cat: string; className?: string }) {
  return item.imageUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={item.imageUrl} alt={item.name} loading="lazy" decoding="async" className={cn("object-cover", className)} /> : <FoodArt name={item.name} category={cat} className={className} />;
}
function Photo({ item, cat, className, shape }: { item: { name: string; imageUrl: string }; cat: string; className: string; shape: Storefront["imageShape"] }) {
  return <div className={cn("overflow-hidden", className)} style={{ borderRadius: shape === "circle" ? "9999px" : shape === "square" ? "4px" : "var(--r-img)" }}><DishImage item={item} cat={cat} className="h-full w-full" /></div>;
}
function Qty({ qty, onChange, small }: { qty: number; onChange: (n: number) => void; small?: boolean }) {
  const b = small ? "h-8 w-8" : "h-10 w-10";
  return <div className="inline-flex items-center r-btn border border-line bg-surface"><button aria-label="Decrease quantity" onClick={() => onChange(qty - 1)} className={cn("grid place-items-center r-btn", b)}><Minus size={15} /></button><span className="w-7 text-center font-semibold tabular-nums" aria-live="polite">{qty}</span><button aria-label="Increase quantity" onClick={() => onChange(qty + 1)} className={cn("grid place-items-center r-btn", b)}><Plus size={15} /></button></div>;
}
function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) { return <div className={cn("flex justify-between py-1", strong && "mt-1 border-t border-line pt-3 text-base font-bold")}><span className={strong ? "" : "text-ink-2"}>{k}</span><span>{v}</span></div>; }

/* ---------------- product sheet ---------------- */
function ProductSheet({ item, menu, cat, onClose }: { item: MenuItem | null; menu: Menu; cat: string; onClose: () => void }) {
  const add = useCart((s) => s.add);
  const [sel, setSel] = useState<Record<string, string[]>>({}), [qty, setQty] = useState(1), [note, setNote] = useState(""), [err, setErr] = useState("");
  useEffect(() => { setSel({}); setQty(1); setNote(""); setErr(""); }, [item?.id]);
  if (!item) return <Dialog bottom open={false} onClose={onClose} title="" children={null} />;
  const groups = menu.groups.filter((g) => item.groupIds.includes(g.id));
  const extra = groups.flatMap((g) => g.options.filter((o) => sel[g.id]?.includes(o.id))).reduce((s, o) => s + o.price, 0);
  const toggle = (gid: string, oid: string, max: number) => setSel((s) => { const cur = s[gid] ?? []; if (max === 1) return { ...s, [gid]: [oid] }; return { ...s, [gid]: cur.includes(oid) ? cur.filter((x) => x !== oid) : cur.length < max ? [...cur, oid] : cur }; });
  const submit = () => {
    const bad = groups.find((g) => (sel[g.id]?.length ?? 0) < g.min); if (bad) return setErr(`Please choose ${bad.min === 1 ? "an option" : `at least ${bad.min}`} for ${bad.name}.`);
    const opts = groups.flatMap((g) => g.options.filter((o) => sel[g.id]?.includes(o.id)));
    add({ productId: item.id, name: item.name, unit: item.price + extra, qty, modifierIds: opts.map((o) => o.id), mods: opts.map((o) => o.name), note: note.trim(), imageUrl: item.imageUrl }); onClose();
  };
  return (
    <Dialog bottom open onClose={onClose} title={item.name} footer={<Button variant="primary" className="h-12 w-full justify-center r-btn text-base" onClick={submit}>Add to cart · {money((item.price + extra) * qty)}</Button>}>
      <DishImage item={item} cat={cat} className="-mx-5 -mt-4 aspect-[16/10] w-[calc(100%+2.5rem)]" />
      <div><div className="flex items-center gap-2"><FoodDot f={item.food} /><span className="text-xs text-ink-2">{item.prep} min</span></div><p className="mt-1 text-ink-2">{item.description}</p></div>
      {groups.map((g) => (
        <fieldset key={g.id}><legend className="mb-2 flex w-full items-baseline justify-between font-semibold">{g.name}<span className="text-xs font-normal text-ink-2">{g.required ? "Required" : "Optional"}{g.max > 1 && ` · up to ${g.max}`}</span></legend>
          <div className="flex flex-wrap gap-2">{g.options.map((o) => { const on = !!sel[g.id]?.includes(o.id); return <button key={o.id} type="button" aria-pressed={on} onClick={() => toggle(g.id, o.id, g.max)} className={cn("r-btn border px-4 py-2 text-[13px] font-semibold transition-colors", on ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface")}>{o.name}{o.price ? ` +${money(o.price)}` : ""}</button>; })}</div></fieldset>))}
      <TextAreaField label="Special instructions" optional value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder="e.g. Less oil, no onions" />
      {err && <p role="alert" className="text-bad">{err}</p>}
      <div className="flex items-center justify-between"><span className="font-semibold">Quantity</span><Qty qty={qty} onChange={(n) => setQty(Math.max(1, Math.min(20, n)))} /></div>
    </Dialog>
  );
}

/* ---------------- orders (tracking) ---------------- */
const STEPS_DINE = ["Received", "Accepted", "Preparing", "Ready", "On its way", "Served"], STEPS_TAKE = ["Received", "Accepted", "Preparing", "Ready for pickup", "Collected"];
const STEP_IDX: Record<string, number> = { PENDING_CONFIRMATION: 0, CONFIRMED: 1, PREPARING: 2, PARTIALLY_READY: 2, READY: 3, OUT_FOR_DELIVERY: 4 };
function OrderCard({ o, featured, onAgain, onCancel }: { o: LiveOrder; featured?: boolean; onAgain: () => void; onCancel: () => void }) {
  const dine = o.type === "DINE_IN", steps = dine ? STEPS_DINE : STEPS_TAKE, done = o.status === "COMPLETED", ended = o.status === "REJECTED" || o.status === "CANCELLED", idx = done ? steps.length - 1 : STEP_IDX[o.status] ?? 0;
  return (
    <article className="overflow-hidden r-card border border-line bg-surface">
      {featured && <div className="p-5 text-center text-accent-ink" style={{ background: "linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #000))" }}><p className="text-xs uppercase tracking-widest opacity-80">{dine ? "Latest table order" : "Pickup code"}</p><p className="font-display text-5xl font-semibold">{o.number}</p><p className="font-semibold">{o.where}</p></div>}
      <div className="p-4">
        {!featured && <div className="mb-2 flex items-center justify-between"><p className="text-xl font-bold">{o.number}</p><span className="text-xs text-ink-2">{new Date(o.createdAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })}</span></div>}
        {o.status === "AWAITING_PAYMENT" ? <p role="status" className="rounded-field bg-warn-bg p-3 text-warn"><b>Waiting for payment.</b> Once it’s confirmed the order goes straight to the kitchen.</p> : ended ? <p role="status" className="rounded-field bg-bad-bg p-3 text-bad"><b>{o.status === "REJECTED" ? "The restaurant couldn’t accept this order." : "Order cancelled."}</b>{o.reason ? ` ${o.reason}` : ""}</p> : (<>
          <div className="mb-1 flex items-center gap-1" aria-hidden>{steps.map((s, i) => <span key={s} className={cn("h-1.5 flex-1 r-btn", i <= idx ? "bg-accent" : "bg-line", i === idx && !done && "animate-pulse")} />)}</div>
          <p className="text-[13px] font-bold text-accent" aria-live="polite">{done ? steps[steps.length - 1] : steps[idx]}{o.status === "PARTIALLY_READY" && " · some items are ready"}{o.status === "OUT_FOR_DELIVERY" && o.waiter ? ` · ${o.waiter} is bringing it` : ""}</p></>)}
        <div className="mt-3">{o.items.map((i) => <div key={i.id} className="flex justify-between gap-3 border-t border-line py-1.5 first:border-0"><span>{i.qty} × {i.name}{i.mods.length > 0 && <span className="block text-xs text-ink-2">{i.mods.join(" · ")}</span>}</span><span className="flex-none text-xs text-ink-2">{["READY", "DELIVERED"].includes(i.status) ? "Ready" : i.status === "PREPARING" ? "Preparing" : "Waiting"}</span></div>)}</div>
        <div className="mt-1 flex justify-between border-t border-line pt-2 font-semibold"><span>Order total</span><span>{money(o.total)}</span></div>
        <div className="mt-3 flex gap-2">{o.status === "PENDING_CONFIRMATION" && <Button className="h-10 flex-1 justify-center r-btn" onClick={onCancel}>Cancel order</Button>}<Button className="h-10 flex-1 justify-center r-btn" onClick={onAgain}>Order these again</Button></div>
      </div>
    </article>
  );
}
function TakeawayOrder({ entry, featured, onAgain }: { entry: { id: string; k: string }; featured: boolean; onAgain: (o: LiveOrder) => void }) {
  const { order: o } = useOrderStream(entry.id, { k: entry.k }); const [msg, setMsg] = useState("");
  if (!o) return <Skeleton className="h-40 r-card" />;
  return <><OrderCard o={o} featured={featured} onAgain={() => onAgain(o)} onCancel={async () => { const r = await api(`/api/public/orders/${o.id}/cancel`, { k: entry.k }); if (!r.ok) setMsg(r.message); }} />{msg && <p className="text-bad">{msg}</p>}</>;
}
const REQ_TXT: Record<string, string> = { CALL_WAITER: "Call waiter", BILL: "Request bill", ASSIST: "Need help" };
function OrdersView({ tableToken, slug, takeaway, onBack, onAgain }: { tableToken?: string; slug: string; takeaway: { id: string; k: string; slug: string }[]; onBack: () => void; onAgain: (o: LiveOrder) => void }) {
  const { data: ts, connected } = useTableSession<PublicTable>(tableToken ?? null), [msg, setMsg] = useState("");
  const send = async (type: string) => { const r = await api<{ assignedName: string | null }>(`/api/tables/${tableToken}/requests`, { type }); setMsg(r.ok ? "" : r.message); };
  const mine = takeaway.filter((x) => x.slug === slug);
  return (
    <div className="space-y-4 p-4">
      <button onClick={onBack} className="flex items-center gap-1 text-[13px] font-semibold text-accent"><ArrowLeft size={16} aria-hidden />Back to menu</button>
      <div className="flex items-center justify-between"><h1 className="font-display text-4xl font-semibold">Your orders</h1>{tableToken && <ConnectionStatus connected={connected || ts !== null} />}</div>
      {tableToken ? (ts === null ? <div className="space-y-3"><Skeleton className="h-32 r-card" /><Skeleton className="h-48 r-card" /></div> : <>
        <p className="text-ink-2">Table {String(ts.table).padStart(2, "0")} · {ts.orders.length} order{ts.orders.length === 1 ? "" : "s"} this visit. Orders from other tables are never shown here.</p>
        {ts.orders.length === 0 && <EmptyState title="No orders yet" text="Orders you place from this table appear here."><Button variant="primary" className="r-btn" onClick={onBack}>Browse menu</Button></EmptyState>}
        {ts.orders.map((o, i) => <OrderCard key={o.id} o={o} featured={i === 0} onAgain={() => onAgain(o)} onCancel={async () => { const r = await api(`/api/public/orders/${o.id}/cancel`, { token: tableToken }); if (!r.ok) setMsg(r.message); }} />)}
        {ts.bill && <section className="r-card border border-line bg-surface p-5"><h2 className="mb-1 font-semibold">Table bill so far</h2><Row k="Subtotal" v={money(ts.bill.subtotal)} />{ts.bill.discount > 0 && <Row k="Discount" v={`−${money(ts.bill.discount)}`} />}<Row k="Taxes" v={money(ts.bill.tax)} />{ts.bill.serviceCharge > 0 && <Row k={`Service charge ${ts.bill.serviceChargePct}%`} v={money(ts.bill.serviceCharge)} />}{ts.bill.roundOff !== 0 && <Row k="Round off" v={money(ts.bill.roundOff)} />}<Row k="Total" v={money(ts.bill.total)} strong />
          <p className="mt-1 text-xs text-ink-2">All orders from this table are billed together. Pay at the counter or ask for the bill below.{ts.bill.pending > 0 ? ` ${ts.bill.pending} order${ts.bill.pending > 1 ? "s are" : " is"} still being served.` : ""}</p></section>}
        {ts.requests.length > 0 && <div className="space-y-2">{ts.requests.map((r) => <p key={r.id} role="status" className="r-img bg-info-bg p-3 text-info"><b>{REQ_TXT[r.type]}</b>: {r.status === "ACKNOWLEDGED" ? `${r.assignedName ?? "A waiter"} is on the way.` : r.assignedName ? `${r.assignedName} has been notified.` : "Staff have been notified."}</p>)}</div>}
        {msg && <p role="alert" className="rounded-field bg-bad-bg p-3 text-bad">{msg}</p>}
        <div className="grid grid-cols-3 gap-2">{(["CALL_WAITER", "BILL", "ASSIST"] as const).map((t) => { const open = ts.requests.some((r) => r.type === t); return <Button key={t} disabled={open} className="h-12 justify-center r-btn px-2 text-xs" onClick={() => send(t)}>{open ? "Sent ✓" : REQ_TXT[t]}</Button>; })}</div>
        <Button variant="primary" className="h-12 w-full justify-center r-btn" onClick={onBack}>Order more</Button></>)
      : <>{mine.length === 0 && <EmptyState title="No orders yet" text="Orders you place from this device appear here."><Button variant="primary" className="r-btn" onClick={onBack}>Browse menu</Button></EmptyState>}{mine.slice(0, 5).map((e, i) => <TakeawayOrder key={e.id} entry={e} featured={i === 0} onAgain={onAgain} />)}<Button variant="primary" className="h-12 w-full justify-center r-btn" onClick={onBack}>Order more</Button></>}
    </div>
  );
}

/* ---------------- main ---------------- */
export function OrderingApp({ tableToken, slug, branchId }: { tableToken?: string; slug?: string; branchId?: string }) {
  const { lines, setQty, clear, remember, takeaway, ensureScope, add } = useCart(), router = useRouter();
  const [menu, setMenu] = useState<Menu | null>(null), [menuErr, setMenuErr] = useState(""), [view, setView] = useState<View>("menu"), [cat, setCat] = useState("all"), [q, setQ] = useState(""), [showSearch, setShowSearch] = useState(false), [sheet, setSheet] = useState<MenuItem | null>(null);
  const [mounted, setMounted] = useState(false), [quote, setQuote] = useState<Quote | null>(null), [qErr, setQErr] = useState(""), [coupon, setCoupon] = useState(""), [cIn, setCIn] = useState(""), [cErr, setCErr] = useState("");
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [errs, setErrs] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [submitErr, setSubmitErr] = useState(""), idem = useRef(""), [active, setActive] = useState(""), [payMethod, setPayMethod] = useState<"PAY_AT_COUNTER" | "ONLINE">("PAY_AT_COUNTER"), [sim, setSim] = useState<{ order: LiveOrder; amount: number } | null>(null);

  useEffect(() => { void useCart.persist.rehydrate(); setMounted(true); }, []);
  useEffect(() => { void (async () => { const r = await api<Menu>(tableToken ? `/api/public/menu?token=${encodeURIComponent(tableToken)}` : `/api/public/menu?slug=${encodeURIComponent(slug ?? "")}${branchId ? `&branch=${encodeURIComponent(branchId)}` : ""}`); if (r.ok) setMenu(r.data); else setMenuErr(r.message); })(); }, [tableToken, slug, branchId]);
  useEffect(() => { if (menu && mounted) ensureScope(menu.restaurant.slug); }, [menu, mounted, ensureScope]);
  useEffect(() => { if (new URLSearchParams(window.location.search).get("view") === "orders") setView("track"); }, []);

  useEffect(() => { if (menu && slug && menu.restaurant.slug !== slug) router.replace(`/r/${menu.restaurant.slug}${branchId ? `?b=${branchId}` : ""}`); }, [menu, slug, branchId, router]);
  const { data: ts } = useTableSession<PublicTable>(tableToken ?? null);
  useEffect(() => {
    if (!lines.length || !menu) { setQuote(null); setQErr(""); return; }
    const t = setTimeout(async () => { const r = await api<Quote>("/api/public/quote", { slug: menu.restaurant.slug, items: lines.map((l) => ({ productId: l.productId, quantity: l.qty, modifierIds: l.modifierIds })), coupon: coupon || undefined }); if (r.ok) { setQuote(r.data); setQErr(""); } else { setQuote(null); setQErr(r.message); } }, 250);
    return () => clearTimeout(t);
  }, [lines, coupon, menu]);
  const again = (o: LiveOrder) => { o.items.forEach((i) => add({ productId: i.productId, name: i.name, unit: i.unitPrice, qty: i.qty, modifierIds: i.modifierIds, mods: i.mods, note: i.note ?? "", imageUrl: menu?.items.find((m) => m.id === i.productId)?.imageUrl ?? "" })); setView("menu"); };
  const orderCount = tableToken ? ts?.orders.length ?? 0 : takeaway.filter((x) => x.slug === menu?.restaurant.slug).length;
  const catName = (id: string) => menu?.categories.find((c) => c.id === id)?.name ?? "";
  const sections = useMemo(() => { if (!menu) return []; const term = q.trim().toLowerCase(); return menu.categories.map((c) => ({ ...c, items: menu.items.filter((i) => i.categoryId === c.id && (!term || `${i.name} ${i.description}`.toLowerCase().includes(term))) })).filter((s) => s.items.length); }, [menu, q]);
  useEffect(() => {
    if (view !== "menu" || q || !sections.length) return;
    const io = new IntersectionObserver((es) => { const v = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (v) setActive(v.target.id.replace("cat-", "")); }, { rootMargin: "-120px 0px -65% 0px" });
    sections.forEach((s) => { const el = document.getElementById(`cat-${s.id}`); if (el) io.observe(el); }); return () => io.disconnect();
  }, [sections, view, q]);

  const count = lines.reduce((s, l) => s + l.qty, 0), local = lines.reduce((s, l) => s + l.unit * l.qty, 0), r = menu?.restaurant;
  const inCart = (id: string) => lines.filter((l) => l.productId === id).reduce((s, l) => s + l.qty, 0);
  const applyCoupon = async () => { const code = cIn.trim(); if (!code || !menu) return; const res = await api<Quote>("/api/public/quote", { slug: menu.restaurant.slug, items: lines.map((l) => ({ productId: l.productId, quantity: l.qty, modifierIds: l.modifierIds })), coupon: code }); if (res.ok) { setCoupon(code); setCErr(""); } else setCErr(res.message); };
  const finishOrder = (o: { id: string; ownerKey?: string }) => { idem.current = ""; clear(); if (!tableToken && o.ownerKey && r) remember({ id: o.id, k: o.ownerKey, slug: r.slug }); setCoupon(""); setCIn(""); setPayMethod("PAY_AT_COUNTER"); setView("track"); };
  const confirmPay = async (o: LiveOrder, payload: unknown): Promise<"PAID" | "PENDING" | "FAILED"> => {
    for (let i = 0; i < 5; i++) { const v = await api<{ status: string }>("/api/payments/verify", { orderId: o.id, k: o.ownerKey, token: tableToken, payload }); if (!v.ok) { setSubmitErr(v.message); return "FAILED"; } if (["PAID", "PARTIALLY_REFUNDED", "REFUNDED"].includes(v.data.status)) return "PAID"; if (["FAILED", "EXPIRED", "AMOUNT_MISMATCH"].includes(v.data.status)) return "FAILED"; await new Promise((res) => setTimeout(res, 2000)); }
    return "PENDING";
  };
  const place = async () => {
    if (!r) return; const e: Record<string, string> = {}, online = payMethod === "ONLINE", bad = phone.replace(/\D/g, "").length < 10;
    if (!tableToken && name.trim().length < 2) e.name = "Enter your name."; if ((!tableToken || online) && bad) e.phone = "Enter a 10-digit phone number.";
    setErrs(e); if (Object.keys(e).length) return; setBusy(true); setSubmitErr(""); idem.current ||= crypto.randomUUID();
    const res = await api<LiveOrder & { payment?: { id: string; provider: string; checkout: Checkout } }>("/api/orders", { type: tableToken ? "DINE_IN" : "TAKEAWAY", tableToken, slug: r.slug, branchId: r.branchId, name, phone, paymentMethod: payMethod, coupon: coupon || undefined, items: lines.map((l) => ({ productId: l.productId, quantity: l.qty, modifierIds: l.modifierIds, note: l.note })) }, { "Idempotency-Key": idem.current });
    if (!res.ok) { setBusy(false); setSubmitErr(res.message); if (online) idem.current = ""; return; }
    const o = res.data; if (!online || !o.payment) { setBusy(false); finishOrder(o); return; }
    const cancelIt = async () => { await api(`/api/public/orders/${o.id}/cancel`, { k: o.ownerKey, token: tableToken }); idem.current = ""; };
    try {
      const c = o.payment.checkout; if (c.type === "SIMULATOR") { setSim({ order: o, amount: o.total }); setBusy(false); return; }
      sessionStorage.setItem("fudoo-pay", JSON.stringify({ orderId: o.id, k: o.ownerKey, token: tableToken, slug: r.slug, back: window.location.pathname + window.location.search, takeaway: !tableToken }));
      const out = await runCheckout(c, r.name); if ("redirected" in out) return;
      if ("cancelled" in out) { await cancelIt(); setSubmitErr("Payment cancelled. Your cart is saved."); setBusy(false); return; }
      const st = await confirmPay(o, out.payload); setBusy(false); if (st === "FAILED") { idem.current = ""; setSubmitErr((m) => m || "The payment didn’t go through. Please try again or pay at the counter."); } else finishOrder(o);
    } catch (err) { await cancelIt(); setBusy(false); setSubmitErr(err instanceof Error ? err.message : "Couldn’t open the payment window."); }
  };
  const simulate = async (outcome: "SUCCESS" | "FAIL") => { if (!sim) return; const o = sim.order; const res = await api<{ status: string }>("/api/payments/simulator/complete", { orderId: o.id, k: o.ownerKey, token: tableToken, outcome }); setSim(null); if (res.ok && res.data.status === "PAID") finishOrder(o); else { idem.current = ""; setSubmitErr("The test payment failed. Your cart is saved."); } };
  if (menuErr) return <div className="mx-auto max-w-xl p-4"><ErrorState title="Couldn’t open this menu" text={menuErr}><Button variant="primary" onClick={() => location.reload()}>Try again</Button></ErrorState></div>;
  if (!menu || !r) return <div className="mx-auto max-w-xl space-y-3 p-4"><Skeleton className="h-56 rounded-[28px]" /><Skeleton className="h-10" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div>;
  const st = r.store, theme = { ...themeVars(st, r.brand.accent), fontFamily: "var(--font-body-x)" } as React.CSSProperties, imgShape = st.imageShape;
  const ctx = tableToken ? `Dine-in · Table ${menu.table !== null ? String(menu.table).padStart(2, "0") : "…"}` : "Takeaway";

  return (
    <div style={theme} className="sf min-h-screen bg-bg text-ink">
      <PlatformBanner />
      <div className="mx-auto min-h-screen max-w-xl pb-28 pt-[env(safe-area-inset-top)] shadow-[0_0_0_1px_var(--border)] sm:my-0">
        {view === "track" ? <OrdersView tableToken={tableToken} slug={r.slug} takeaway={takeaway} onBack={() => setView("menu")} onAgain={again} /> : view === "cart" || view === "checkout" ? (
          <div className="space-y-5 p-4">
            <button onClick={() => setView(view === "checkout" ? "cart" : "menu")} className="flex items-center gap-1 text-[13px] font-semibold text-accent"><ArrowLeft size={16} aria-hidden />{view === "checkout" ? "Back to cart" : "Back to menu"}</button>
            <h1 className="font-display text-4xl font-semibold">{view === "cart" ? "Your cart" : "Almost there"}</h1>
            {lines.length === 0 ? <EmptyState title="Your cart is empty" text="Add something delicious from the menu."><Button variant="primary" className="r-btn" onClick={() => setView("menu")}>Browse menu</Button></EmptyState> : <>
              {view === "cart" && <section className="r-card border border-line bg-surface px-4">{lines.map((l) => (
                <div key={l.key} className="flex items-start gap-3 border-t border-line py-4 first:border-0">
                  <DishImage item={{ name: l.name, imageUrl: l.imageUrl }} cat="" className="h-16 w-16 flex-none r-img" />
                  <div className="min-w-0 flex-1"><p className="font-semibold">{l.name}</p>{l.mods.length > 0 && <p className="text-xs text-ink-2">{l.mods.join(" · ")}</p>}{l.note && <p className="text-xs text-ink-2">“{l.note}”</p>}<p className="mt-1 text-ink-2">{money(l.unit)} each</p></div>
                  <div className="flex flex-col items-end gap-1"><Qty small qty={l.qty} onChange={(n) => setQty(l.key, n)} /><span className="font-semibold">{money(l.unit * l.qty)}</span><button aria-label={`Remove ${l.name}`} onClick={() => setQty(l.key, 0)} className="flex items-center gap-1 text-xs text-ink-2 hover:text-bad"><Trash2 size={13} aria-hidden />Remove</button></div></div>))}</section>}
              {view === "cart" && <div className="flex items-end gap-2"><div className="flex-1"><TextField label="Have a coupon?" optional value={cIn} onChange={(e) => setCIn(e.target.value)} error={cErr} placeholder="WELCOME10" /></div><Button className="h-9 r-btn" onClick={applyCoupon}>Apply</Button></div>}
              {view === "checkout" && <section className="space-y-4 r-card border border-line bg-surface p-5"><p className="font-semibold">{ctx}</p>
                <TextField label="Your name" optional={!!tableToken} value={name} onChange={(e) => setName(e.target.value)} error={errs.name} autoComplete="name" /><TextField label="Phone number" optional={!!tableToken && payMethod !== "ONLINE"} inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} error={errs.phone} autoComplete="tel" hint={tableToken && payMethod !== "ONLINE" ? undefined : "Only used for this order. Stored encrypted."} />
                <fieldset><legend className="mb-2 text-[13px] font-medium">Payment</legend><div className="space-y-2">
                  <label className={cn("r-img flex cursor-pointer items-center gap-2 border p-3", payMethod === "PAY_AT_COUNTER" ? "border-accent bg-accent-soft" : "border-line")}><input type="radio" name="pay" checked={payMethod === "PAY_AT_COUNTER"} onChange={() => setPayMethod("PAY_AT_COUNTER")} className="accent-[var(--accent)]" />Pay at the counter</label>
                  {r.online && <label className={cn("r-img flex cursor-pointer items-center gap-2 border p-3", payMethod === "ONLINE" ? "border-accent bg-accent-soft" : "border-line")}><input type="radio" name="pay" checked={payMethod === "ONLINE"} onChange={() => setPayMethod("ONLINE")} className="accent-[var(--accent)]" /><span>Pay online<span className="block text-xs text-ink-2">UPI, cards and netbanking, securely through the restaurant’s payment provider</span></span></label>}</div>
                  {payMethod === "ONLINE" && <p className="mt-2 text-xs text-ink-2">Your phone number is required for the payment receipt. It is stored encrypted.</p>}</fieldset></section>}
              <section className="r-card border border-line bg-surface p-5"><h2 className="mb-1 font-semibold">Bill details</h2>{qErr ? <p role="alert" className="text-bad">{qErr}</p> : !quote ? <Skeleton className="h-20" /> : <><Row k="Subtotal" v={money(quote.subtotal)} />{quote.discount > 0 && <Row k={`Discount (${quote.coupon})`} v={`−${money(quote.discount)}`} />}<Row k="Taxes" v={money(quote.tax)} /><Row k="To pay" v={money(quote.total)} strong /></>}</section>
              {submitErr && <p role="alert" className="rounded-field bg-bad-bg p-3 text-bad">{submitErr}</p>}
              {view === "cart" ? <Button variant="primary" className="h-14 w-full justify-center r-btn text-base" disabled={!quote} onClick={() => setView("checkout")}>Continue to checkout</Button> : <Button variant="primary" className="h-14 w-full justify-center r-btn text-base" disabled={!quote || busy || !r.open} onClick={place}>{busy ? (payMethod === "ONLINE" ? "Opening payment…" : "Placing order…") : payMethod === "ONLINE" ? `Pay ${quote ? money(quote.total) : ""}` : `Place order · ${quote ? money(quote.total) : ""}`}</Button>}</>}
          </div>
        ) : (<>
          <header className="relative">
            {st.hero === "minimal" ? <div className="flex items-center gap-3 px-5 pb-2 pt-8">{r.brand.logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.brand.logo} alt="" className="h-12 w-12 r-btn object-cover" />}<div><h1 className="font-display text-4xl font-semibold leading-tight">{r.name}</h1>{r.description && <p className="line-clamp-2 text-[13px] text-ink-2">{r.description}</p>}</div></div> : (
            <div className="relative h-56 overflow-hidden rounded-b-[36px]" style={st.hero === "cover" && r.brand.cover ? undefined : { background: "linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 50%, #000))" }}>
              {st.hero === "cover" && r.brand.cover && /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.brand.cover} alt="" className="h-full w-full object-cover" />}
              {!(st.hero === "cover" && r.brand.cover) && <div aria-hidden className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(circle at 20% 30%, #fff 0 2px, transparent 3px), radial-gradient(circle at 70% 60%, #fff 0 2px, transparent 3px)", backgroundSize: "36px 36px" }} />}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-5 pb-9 text-white">{r.brand.logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.brand.logo} alt="" className="h-14 w-14 flex-none r-btn border-2 border-white bg-white object-cover" />}<div className="min-w-0"><h1 className="font-display text-4xl font-semibold leading-tight drop-shadow">{r.name}</h1>{r.description && <p className="line-clamp-2 text-[13px] opacity-90">{r.description}</p>}</div></div></div>)}
            {st.banner && <p role="note" className="mx-4 mt-3 r-img px-4 py-2.5 text-[13px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{st.banner}</p>}
            <div className={cn("relative z-10 px-4", st.hero === "minimal" ? "mt-2" : "-mt-6")}><div className="r-card flex flex-wrap items-center gap-x-4 gap-y-1 border border-line bg-surface p-4 shadow-sm">
              <span className={cn("inline-flex items-center gap-1 r-btn px-2.5 py-0.5 text-xs font-bold", r.open ? "bg-ok-bg text-ok" : "bg-bad-bg text-bad")}>{r.open ? <Check size={12} aria-hidden /> : <Clock size={12} aria-hidden />}{r.open ? "Open now" : "Closed"}</span>
              <span className="text-[13px] text-ink-2">{r.branch}{r.hours ? ` · ${r.hours}` : ""}</span>{r.phone && <a href={`tel:${r.phone}`} className="ml-auto inline-flex items-center gap-1 text-[13px] font-semibold text-accent"><Phone size={13} aria-hidden />Call</a>}
              <p className="w-full text-[13px] font-semibold text-accent">{ctx}</p>{st.welcome && <p className="w-full text-[13px] text-ink-2">{st.welcome}</p>}</div>
              {!r.open && <p role="status" className="r-img mt-3 bg-bad-bg p-3 text-bad">{r.closedReason ?? "Ordering is closed right now."}</p>}
              {mounted && orderCount > 0 && <button onClick={() => setView("track")} className="r-img mt-3 flex w-full items-center justify-between border border-accent bg-accent-soft p-3 text-left font-semibold text-accent">Your orders ({orderCount})<ChefHat size={18} aria-hidden /></button>}</div>
          </header>
          <div className="sticky top-[env(safe-area-inset-top)] z-20 mt-4 border-b border-line bg-bg/95 px-4 py-2.5 backdrop-blur">
            <div className="flex items-center gap-2"><div className={cn("flex flex-1 overflow-x-auto pb-0.5", st.categoryNav === "pills" ? "gap-2" : "gap-5")}>{menu.categories.map((c) => { const on = (active || cat) === c.id && !q; return st.categoryNav === "pills"
                ? <a key={c.id} href={`#cat-${c.id}`} onClick={() => setCat(c.id)} className={cn("r-btn whitespace-nowrap border px-4 py-1.5 text-[13px] font-semibold transition-colors", on ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface")}>{c.name}</a>
                : <a key={c.id} href={`#cat-${c.id}`} onClick={() => setCat(c.id)} className={cn("whitespace-nowrap border-b-2 px-0.5 pb-1.5 pt-1 text-[13px] font-semibold transition-colors", on ? "border-accent text-accent" : "border-transparent text-ink-2")}>{c.name}</a>; })}</div>
              <button aria-label="Search the menu" aria-pressed={showSearch} onClick={() => setShowSearch((v) => !v)} className="r-btn grid h-9 w-9 flex-none place-items-center border border-line bg-surface">{showSearch ? <X size={16} /> : <Search size={16} />}</button></div>
            {showSearch && <input type="search" autoFocus aria-label="Search dishes" placeholder="Search dishes" value={q} onChange={(e) => setQ(e.target.value)} className="r-btn mt-2 h-10 w-full border border-line bg-surface px-4" />}</div>
          <main className="space-y-8 px-4 py-6">
            {menu.items.length === 0 && <EmptyState title="The menu is being set up" text="This restaurant hasn’t added dishes yet. Please check back soon." />}
            {st.showPopular && !q && menu.items.some((i) => i.popular && i.available) && <section aria-label="Popular dishes"><h2 className="mb-3 flex items-center gap-2 font-display text-2xl font-semibold"><Sparkles size={18} className="text-accent" aria-hidden />Popular right now</h2>
              <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2">{menu.items.filter((i) => i.popular && i.available).map((i) => <button key={i.id} disabled={!r.open} onClick={() => setSheet(i)} className="r-card w-40 flex-none overflow-hidden border border-line bg-surface text-left shadow-sm">{st.showImages && <DishImage item={i} cat={catName(i.categoryId)} className="aspect-[4/5] w-full" />}<div className="p-3">{st.showFoodType && <FoodDot f={i.food} />}<p className="mt-1 line-clamp-2 font-semibold leading-tight">{i.name}</p><p className="mt-1 font-bold">{money(i.price)}</p></div></button>)}</div></section>}
            {sections.length === 0 && menu.items.length > 0 && <EmptyState title="No dishes found" text="Try a different search." />}
            {sections.map((s) => (
              <section key={s.id} id={`cat-${s.id}`} aria-label={s.name} className="scroll-mt-28"><h2 className="mb-3 font-display text-2xl font-semibold">{s.name}</h2>
                <div className={st.layout === "grid" ? "grid grid-cols-2 gap-3" : st.layout === "compact" ? "divide-y divide-line r-card border border-line bg-surface px-3" : "space-y-3"}>{s.items.map((i) => { const n = inCart(i.id), addBtn = (
                  <button disabled={!i.available || !r.open} onClick={() => setSheet(i)} aria-label={`${i.available ? "Add" : "Sold out"}: ${i.name}`} className={cn("r-btn flex h-9 items-center justify-center gap-1 whitespace-nowrap border px-5 text-[13px] font-bold shadow-sm", i.available ? "border-accent bg-surface text-accent" : "border-line bg-surface-2 text-ink-2")}>{i.available ? (n ? `${n} added` : "ADD") : "Sold out"}{i.available && !n && <Plus size={13} aria-hidden />}</button>);
                  const info = (<><div className="flex items-center gap-1.5">{st.showFoodType && <FoodDot f={i.food} />}{i.popular && <span className="text-[11px] font-bold uppercase tracking-wide text-accent">Popular</span>}</div><h3 className="mt-1 font-semibold leading-tight">{i.name}</h3>{st.layout !== "compact" && <p className="mt-1 line-clamp-2 text-xs text-ink-2">{i.description}</p>}<p className="mt-1.5 font-bold">{money(i.price)}{st.showPrepTime && <span className="ml-2 text-xs font-normal text-ink-2">{i.prep} min</span>}</p></>);
                  if (st.layout === "grid") return <article key={i.id} className={cn("r-card flex flex-col border border-line bg-surface p-3", !i.available && "opacity-60")}>{st.showImages && <Photo item={i} cat={s.name} shape={imgShape} className="mb-2 aspect-[4/3] w-full" />}<div className="min-w-0 flex-1">{info}</div><div className="mt-2">{addBtn}</div></article>;
                  if (st.layout === "compact") return <article key={i.id} className={cn("flex items-center gap-3 py-3", !i.available && "opacity-60")}>{st.showImages && <Photo item={i} cat={s.name} shape={imgShape} className="h-14 w-14 flex-none" />}<div className="min-w-0 flex-1">{info}</div>{addBtn}</article>;
                  return (<article key={i.id} className={cn("r-card flex gap-3 border border-line bg-surface p-3", !i.available && "opacity-60")}><div className="min-w-0 flex-1 py-1">{info}</div>
                    <div className="relative flex-none">{st.showImages ? <Photo item={i} cat={s.name} shape={imgShape} className="h-28 w-28" /> : <div className="h-12" />}<div className="absolute -bottom-2 left-1/2 -translate-x-1/2">{addBtn}</div></div></article>); })}</div></section>))}
            {(st.footer || st.social.instagram || st.social.maps || st.social.website) && <footer className="space-y-2 border-t border-line pt-5 text-center text-[13px] text-ink-2">{st.footer && <p>{st.footer}</p>}<p className="flex flex-wrap justify-center gap-4 font-semibold text-accent">{([["Instagram", st.social.instagram], ["Find us on Maps", st.social.maps], ["Website", st.social.website]] as const).filter(([, u]) => u).map(([l, u]) => <a key={l} href={u} target="_blank" rel="noopener noreferrer nofollow">{l}</a>)}</p></footer>}
            {r.poweredBy && <p className="pb-4 text-center text-xs text-ink-2">Powered by {r.poweredBy}</p>}
          </main></>)}
        {view === "menu" && mounted && count > 0 && <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-xl p-3 pb-[calc(12px+env(safe-area-inset-bottom))]"><button onClick={() => setView("cart")} className="flex h-14 w-full items-center justify-between r-btn bg-accent px-6 font-semibold text-accent-ink shadow-pop"><span className="flex items-center gap-2"><ShoppingBag size={18} aria-hidden />{count} item{count > 1 ? "s" : ""}</span><span>View cart · {money(local)}</span></button></div>}
        <Dialog open={!!sim} onClose={() => void simulate("FAIL")} title="Test payment (no real money)" footer={<><Button onClick={() => void simulate("FAIL")}>Fail the payment</Button><Button variant="primary" onClick={() => void simulate("SUCCESS")}>Pay {money(sim?.amount ?? 0)}</Button></>}><p className="text-ink-2">The restaurant’s payment gateway is in development-simulator mode. This runs the real signed-webhook flow without moving any money.</p></Dialog>
        <ProductSheet item={sheet} menu={menu} cat={sheet ? catName(sheet.categoryId) : ""} onClose={() => setSheet(null)} />
      </div>
    </div>
  );
}
