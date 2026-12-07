"use client";
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import type { Storefront } from "@repo/types";
import { Button, PageHeader, Switch, TextAreaField, TextField, THEMES, cn, themeVars } from "@repo/ui";
import { api } from "@repo/live";
import { useStore } from "@/lib/store";
import { toast } from "@/lib/toast";
import { CUSTOMER_URL } from "@/lib/config";
import { ImagePicker } from "@/components/image-picker";
import { useAdmin } from "@/components/shell/admin-context";

type Opt<T extends string> = { id: T; label: string };
const THEME_OPTS: Opt<Storefront["theme"]>[] = [{ id: "cream", label: "Warm cream" }, { id: "mint", label: "Fresh mint" }, { id: "midnight", label: "Midnight" }, { id: "ocean", label: "Ocean" }, { id: "terracotta", label: "Terracotta" }, { id: "custom", label: "My colour" }];
function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Opt<T>[]; onChange: (v: T) => void }) {
  return <fieldset><legend className="mb-1.5 text-[13px] font-medium">{label}</legend><div className="flex flex-wrap gap-1.5">{options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)} className={cn("rounded-full border px-3.5 py-1.5 text-[13px] font-semibold", value === o.id ? "border-accent bg-accent text-accent-ink" : "border-line bg-surface hover:bg-surface-2")}>{o.label}</button>)}</div></fieldset>;
}
const Toggle = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) => <div className="flex items-center justify-between gap-4"><span>{label}</span><Switch checked={checked} label={label} onChange={onChange} /></div>;

function Preview({ s, accent, name, cover, logo }: { s: Storefront; accent: string; name: string; cover: string; logo: string }) {
  const dishes = (useStore((st) => st.products) ?? []).slice(0, 3), cats = (useStore((st) => st.categories) ?? []).slice(0, 3), vars = themeVars(s, accent) as React.CSSProperties;
  const rows = dishes.length ? dishes.map((d) => ({ n: d.name, p: d.price, img: d.imageUrl })) : [{ n: "Your first dish", p: 0, img: "" }, { n: "Your second dish", p: 0, img: "" }];
  const imgR = s.imageShape === "circle" ? "9999px" : s.imageShape === "square" ? "4px" : "var(--r-img)", imgBox = s.layout === "grid" ? "mb-2 aspect-[4/3] w-full" : s.layout === "compact" ? "h-9 w-9 flex-none" : "h-14 w-14 flex-none";
  return (
    <div style={{ ...vars, background: "var(--bg)", color: "var(--text)", fontFamily: "var(--font-body-x)" }} className="overflow-hidden rounded-[28px] border border-line shadow-pop" aria-label="Preview of your ordering page">
      {s.hero !== "minimal" ? <div className="relative h-28 p-4 text-white" style={s.hero === "cover" && cover ? undefined : { background: "linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 50%, #000))" }}>
        {s.hero === "cover" && cover && /* eslint-disable-next-line @next/next/no-img-element */ <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />}<div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
        <div className="relative flex h-full items-end gap-2">{logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logo} alt="" className="h-9 w-9 rounded-full bg-white object-cover" />}<p style={{ fontFamily: "var(--font-display-x)" }} className="text-2xl font-semibold leading-tight">{name || "Your restaurant"}</p></div></div>
        : <div className="flex items-center gap-2 p-4">{logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={logo} alt="" className="h-8 w-8 rounded-full object-cover" />}<p style={{ fontFamily: "var(--font-display-x)" }} className="text-2xl font-semibold">{name || "Your restaurant"}</p></div>}
      {s.banner && <p className="px-4 py-2 text-[12px] font-semibold" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{s.banner}</p>}
      {s.welcome && <p className="px-4 pt-3 text-[13px]" style={{ color: "var(--text-2)" }}>{s.welcome}</p>}
      <div className="flex gap-1.5 overflow-hidden px-4 py-3">{(cats.length ? cats.map((c) => c.name) : ["Starters", "Mains", "Drinks"]).map((c, i) => <span key={c} className={cn("whitespace-nowrap text-[11px] font-semibold", s.categoryNav === "pills" ? "border px-3 py-1" : "border-b-2 px-1 pb-1")} style={s.categoryNav === "pills" ? { borderRadius: "var(--r-btn)", borderColor: i === 0 ? "var(--accent)" : "var(--border)", background: i === 0 ? "var(--accent)" : "var(--surface)", color: i === 0 ? "var(--accent-ink)" : "var(--text)" } : { borderColor: i === 0 ? "var(--accent)" : "transparent", color: i === 0 ? "var(--accent)" : "var(--text-2)" }}>{c}</span>)}</div>
      <div className={cn("gap-2 px-4 pb-4", s.layout === "grid" ? "grid grid-cols-2" : "space-y-2")}>{rows.map((r) => (
        <div key={r.n} className={cn("border p-2", s.layout === "grid" ? "" : "flex items-center gap-2")} style={{ background: "var(--surface)", borderColor: "var(--border)", borderRadius: "var(--r-card)" }}>
          {s.showImages && (r.img ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.img} alt="" className={cn("object-cover", imgBox)} style={{ borderRadius: imgR }} /> : <div className={imgBox} style={{ borderRadius: imgR, background: "var(--accent-soft)" }} />)}
          <div className="min-w-0 flex-1"><p className="truncate text-[12px] font-semibold">{s.showFoodType && <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm border-2 border-ok align-middle" />}{r.n}</p>{s.showPrepTime && <p className="text-[10px]" style={{ color: "var(--text-2)" }}>15 min</p>}{r.p > 0 && <p className="text-[12px] font-bold">₹{r.p}</p>}</div></div>))}</div>
      {s.footer && <p className="border-t px-4 py-2 text-center text-[10px]" style={{ borderColor: "var(--border)", color: "var(--text-2)" }}>{s.footer}</p>}
    </div>
  );
}
export default function StorefrontPage() {
  const { isOwner } = useAdmin(), profile = useStore((s) => s.profile), tenant = useStore((s) => s.tenant), saveProfile = useStore((s) => s.saveProfile);
  const [s, setS] = useState<Storefront | null>(profile?.store ?? null), [brand, setBrand] = useState(profile?.brand ?? { accent: "#52634A", cover: "", logo: "" }), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  useEffect(() => { if (profile) { setS(profile.store); setBrand(profile.brand); } }, [profile]);
  if (!isOwner) return <p className="text-ink-2">Only the owner can customise the ordering page.</p>; if (!s || !profile) return null;
  const set = <K extends keyof Storefront>(k: K, v: Storefront[K]) => setS((x) => (x ? { ...x, [k]: v } : x)), dirty = JSON.stringify(s) !== JSON.stringify(profile.store) || JSON.stringify(brand) !== JSON.stringify(profile.brand);
  const save = async () => { setBusy(true); setErr(""); const r = await api("/api/admin/storefront/save", s); if (!r.ok) { setBusy(false); setErr(r.message); return; } const ok = await saveProfile({ ...profile, brand }); setBusy(false); if (ok) toast("Ordering page updated. Guests see it right away."); };
  const link = `${CUSTOMER_URL}/r/${tenant?.slug ?? ""}`;
  return (
    <>
      <PageHeader title="Ordering page" description="Make the page your guests order from look like your restaurant." actions={<><a href={link} target="_blank" rel="noopener noreferrer"><Button><ExternalLink size={14} aria-hidden />Open live page</Button></a><Button disabled={!dirty} onClick={() => { setS(profile.store); setBrand(profile.brand); }}>Discard</Button><Button variant="primary" disabled={!dirty || busy} onClick={save}>{busy ? "Saving…" : "Save changes"}</Button></>} />
      {err && <p role="alert" className="mb-4 rounded-field bg-bad-bg p-3 text-bad">{err}</p>}
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 max-w-3xl space-y-6">
          <section className="space-y-5 rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">Look and feel</h2>
            <fieldset><legend className="mb-1.5 text-[13px] font-medium">Colour theme</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{THEME_OPTS.map((o) => { const th = o.id === "custom" ? { ...THEMES.cream, accent: brand.accent } : THEMES[o.id]; return <button key={o.id} type="button" aria-pressed={s.theme === o.id} onClick={() => set("theme", o.id)} className={cn("rounded-field border-2 p-2 text-left", s.theme === o.id ? "border-accent" : "border-line")}><span className="flex h-8 overflow-hidden rounded-control"><span className="flex-1" style={{ background: th.bg }} /><span className="flex-1" style={{ background: th.surface }} /><span className="flex-1" style={{ background: th.accent }} /></span><span className="mt-1 block text-[13px] font-semibold">{o.label}</span></button>; })}</div></fieldset>
            {s.theme === "custom" && <div><label htmlFor="acc" className="mb-1 block text-[13px] font-medium">Your brand colour</label><input id="acc" type="color" value={brand.accent} onChange={(e) => setBrand({ ...brand, accent: e.target.value })} className="h-10 w-24 cursor-pointer rounded-field border border-line bg-surface" /></div>}
            <Seg label="Font style" value={s.font} onChange={(v) => set("font", v)} options={[{ id: "editorial", label: "Editorial (serif headings)" }, { id: "modern", label: "Modern (clean sans)" }, { id: "friendly", label: "Friendly (rounded)" }]} />
            <Seg label="Corners" value={s.radius} onChange={(v) => set("radius", v)} options={[{ id: "soft", label: "Soft" }, { id: "sharp", label: "Sharp" }, { id: "pill", label: "Very round" }]} /></section>
          <section className="space-y-5 rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">Layout</h2>
            <Seg label="Top of the page" value={s.hero} onChange={(v) => set("hero", v)} options={[{ id: "cover", label: "Cover photo" }, { id: "gradient", label: "Colour gradient" }, { id: "minimal", label: "Minimal (name only)" }]} />
            <Seg label="Menu layout" value={s.layout} onChange={(v) => set("layout", v)} options={[{ id: "list", label: "Cards" }, { id: "grid", label: "Two columns" }, { id: "compact", label: "Compact list" }]} />
            <Seg label="Dish photos" value={s.imageShape} onChange={(v) => set("imageShape", v)} options={[{ id: "rounded", label: "Rounded" }, { id: "square", label: "Square" }, { id: "circle", label: "Circle" }]} />
            <Seg label="Category navigation" value={s.categoryNav} onChange={(v) => set("categoryNav", v)} options={[{ id: "pills", label: "Pills" }, { id: "underline", label: "Underlined tabs" }]} />
            <div className="space-y-3"><Toggle label="Show dish photos" checked={s.showImages} onChange={(v) => set("showImages", v)} /><Toggle label="Show a “Popular” section" checked={s.showPopular} onChange={(v) => set("showPopular", v)} /><Toggle label="Show veg / non-veg marks" checked={s.showFoodType} onChange={(v) => set("showFoodType", v)} /><Toggle label="Show preparation time" checked={s.showPrepTime} onChange={(v) => set("showPrepTime", v)} /></div></section>
          <section className="space-y-4 rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">Images</h2><div className="grid gap-6 sm:grid-cols-2"><ImagePicker label="Cover photo" value={brand.cover} onChange={(u) => setBrand({ ...brand, cover: u })} maxSide={1600} aspect="aspect-[16/7]" /><ImagePicker label="Logo" value={brand.logo} onChange={(u) => setBrand({ ...brand, logo: u })} maxSide={400} aspect="aspect-square" /></div></section>
          <section className="space-y-4 rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">Words and links</h2>
            <TextField label="Welcome message" optional value={s.welcome} onChange={(e) => set("welcome", e.target.value)} maxLength={160} hint="Shown under your name." /><TextField label="Announcement banner" optional value={s.banner} onChange={(e) => set("banner", e.target.value)} maxLength={160} hint="e.g. Free dessert with every thali this week." />
            <TextAreaField label="Footer note" optional value={s.footer} onChange={(e) => set("footer", e.target.value)} maxLength={200} rows={2} />
            <div className="grid gap-4 sm:grid-cols-3">{(["instagram", "maps", "website"] as const).map((k) => <TextField key={k} label={k === "maps" ? "Google Maps" : k[0]!.toUpperCase() + k.slice(1)} optional type="url" value={s.social[k]} onChange={(e) => set("social", { ...s.social, [k]: e.target.value })} placeholder="https://…" />)}</div></section>
        </div>
        <aside className="xl:sticky xl:top-24 xl:self-start"><p className="mb-2 text-[13px] font-semibold text-ink-2">Preview</p><Preview s={s} accent={brand.accent} name={profile.name} cover={brand.cover} logo={brand.logo} /><p className="mt-2 text-xs text-ink-2">The preview uses your real dishes. Save to publish.</p></aside>
      </div>
    </>
  );
}
