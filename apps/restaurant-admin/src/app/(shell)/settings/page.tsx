"use client";
import { useEffect, useState } from "react";
import { Button, PageHeader, SelectField, Switch, TextAreaField, TextField } from "@repo/ui";
import { useStore, type Profile } from "@/lib/store";
import { toast } from "@/lib/toast";
import Link from "next/link";
import { useAdmin } from "@/components/shell/admin-context";
import { CUSTOMER_URL } from "@/lib/config";

function Section({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) { return <section className="rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">{title}</h2>{note && <p className="mb-4 mt-1 text-xs text-ink-2">{note}</p>}<div className="mt-4 space-y-4">{children}</div></section>; }
function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) { return <div className="flex items-center justify-between gap-4"><div><p className="font-medium">{label}</p>{hint && <p className="text-xs text-ink-2">{hint}</p>}</div>{children}</div>; }
export default function SettingsPage() {
  const saved = useStore((s) => s.profile), tenant = useStore((s) => s.tenant), save = useStore((s) => s.saveProfile), { isOwner } = useAdmin();
  const [d, setD] = useState<Profile | null>(saved ?? null), [errs, setErrs] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  useEffect(() => { if (saved) setD(saved); }, [saved]);
  if (!d || !saved) return null;
  if (!isOwner) return <p className="text-ink-2">Only the owner can change restaurant settings.</p>;
  const dirty = JSON.stringify(d) !== JSON.stringify(saved), link = `${CUSTOMER_URL}/r/${tenant?.slug ?? ""}`;
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setD((x) => (x ? { ...x, [k]: v } : x));
  const submit = async () => {
    const e: Record<string, string> = {};
    if (d.name.trim().length < 2) e.name = "Enter the restaurant name."; if (!/^[+\d][\d\s-]{6,}$/.test(d.phone)) e.phone = "Enter a valid phone number."; if (!Number.isFinite(d.pickupMinutes) || d.pickupMinutes < 5 || d.pickupMinutes > 120) e.pickup = "Enter 5–120 minutes."; if (!Number.isFinite(d.serviceChargePct) || d.serviceChargePct < 0 || d.serviceChargePct > 20) e.charge = "Enter 0–20%.";
    setErrs(e); if (Object.keys(e).length) return toast("Fix the highlighted fields.", "bad"); setBusy(true); const ok = await save({ ...d, name: d.name.trim() }); setBusy(false); if (ok) toast("Settings saved");
  };
  return (
    <>
      <PageHeader title="Settings" description="Restaurant profile, ordering rules and branding." actions={<><Button disabled={!dirty} onClick={() => { setD(saved); setErrs({}); }}>Discard</Button><Button variant="primary" disabled={!dirty || busy} onClick={submit}>{busy ? "Saving…" : "Save changes"}</Button></>} />
      <div className="max-w-3xl space-y-6">
        <Section title="Restaurant profile"><TextField label="Restaurant name" value={d.name} onChange={(e) => set("name", e.target.value)} error={errs.name} /><TextAreaField label="Description" optional value={d.description} onChange={(e) => set("description", e.target.value)} hint="Shown on the customer ordering page." />
          <TextField label="Opening hours" optional value={d.hours ?? ""} onChange={(e) => set("hours", e.target.value)} placeholder="e.g. 11:00 – 23:00 daily" hint="Shown to guests on the ordering page." />
          <div className="grid gap-4 sm:grid-cols-2"><TextField label="Contact number" value={d.phone} onChange={(e) => set("phone", e.target.value)} error={errs.phone} /><SelectField label="Currency" value={d.currency} onChange={(e) => set("currency", e.target.value)} options={["INR", "AED", "SGD", "GBP"]} /></div></Section>
        <Section title="Customer ordering link" note="Guests can open this for takeaway. It follows your restaurant name, and older links keep working."><div className="flex flex-wrap items-center gap-2"><code className="min-w-0 flex-1 break-all rounded-field bg-surface-2 px-3 py-2 text-[13px]">{link}</code><Button onClick={() => { void navigator.clipboard?.writeText(link); toast("Link copied"); }}>Copy</Button></div></Section>
        <Section title="Customer ordering page" note="Colours, fonts, layout, photos and messages are in their own page."><Link href="/storefront"><Button>Customise the ordering page</Button></Link></Section>
        <Section title="Ordering rules">
          <Row label="Accept online orders" hint="Turn off to pause all ordering."><Switch checked={d.acceptOrders} label="Accept online orders" onChange={(v) => set("acceptOrders", v)} /></Row>
          <Row label="Accept orders automatically" hint="Skip manual confirmation in the kitchen."><Switch checked={d.autoAccept} label="Auto accept" onChange={(v) => set("autoAccept", v)} /></Row>
          <Row label="Assign waiters automatically" hint="When food is ready, the best on-duty waiter is picked and alerted."><Switch checked={d.autoAssign} label="Auto assign" onChange={(v) => set("autoAssign", v)} /></Row>
          <Row label="Allow guest ordering" hint="Customers can order without an account."><Switch checked={d.guestOrdering} label="Guest ordering" onChange={(v) => set("guestOrdering", v)} /></Row>
          <div className="grid gap-4 sm:grid-cols-2"><TextField label="Takeaway pickup estimate (min)" type="number" value={d.pickupMinutes} onChange={(e) => set("pickupMinutes", Number(e.target.value))} error={errs.pickup} /><TextField label="Service charge (%)" type="number" value={d.serviceChargePct} onChange={(e) => set("serviceChargePct", Number(e.target.value))} error={errs.charge} /></div></Section>
        <Section title="Service mode"><SelectField label="How are dine-in orders handed over?" value={d.serviceMode} onChange={(e) => set("serviceMode", e.target.value as Profile["serviceMode"])} options={[{ value: "SELF", label: "Self-service: customer collects at the counter" }, { value: "TABLE", label: "Table service: waiter delivers" }, { value: "HYBRID", label: "Hybrid: choose per order" }]} /></Section>
      </div>
    </>
  );
}
