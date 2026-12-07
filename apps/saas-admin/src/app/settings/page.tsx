"use client";
import { useEffect, useState } from "react";
import { Button, PageHeader, Switch, TextAreaField, TextField } from "@repo/ui";
import { useStore, type PlatformSettings } from "@/lib/store";

export default function SettingsPage() {
  const saved = useStore((s) => s.platform), post = useStore((s) => s.post);
  const [d, setD] = useState<PlatformSettings>(saved), [errs, setErrs] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false);
  useEffect(() => setD(saved), [saved]);
  const dirty = JSON.stringify(d) !== JSON.stringify(saved);
  const submit = async () => {
    const e: Record<string, string> = {};
    if (d.name.trim().length < 2) e.name = "Enter the platform name."; if (!/^\S+@\S+\.\S+$/.test(d.supportEmail)) e.email = "Enter a valid email."; if (!Number.isInteger(d.trialDays) || d.trialDays < 0 || d.trialDays > 90) e.trial = "Enter 0–90 days.";
    setErrs(e); if (Object.keys(e).length) return; setBusy(true); await post("settings", d, "Settings saved. Every app updates immediately."); setBusy(false);
  };
  return (
    <>
      <PageHeader title="Settings" description="Platform-wide configuration. Changes reach every app straight away." actions={<><Button disabled={!dirty} onClick={() => { setD(saved); setErrs({}); }}>Discard</Button><Button variant="primary" disabled={!dirty || busy} onClick={submit}>{busy ? "Saving…" : "Save changes"}</Button></>} />
      <div className="max-w-2xl space-y-6">
        <section className="space-y-4 rounded-card border border-line bg-surface p-5"><h2 className="text-card font-semibold">General</h2>
          <TextField label="Platform name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} error={errs.name} hint="Shown in every app’s header and sign-in." /><TextField label="Support email" type="email" value={d.supportEmail} onChange={(e) => setD({ ...d, supportEmail: e.target.value })} error={errs.email} />
          <TextField label="Default trial length (days)" type="number" value={d.trialDays} onChange={(e) => setD({ ...d, trialDays: Number(e.target.value) })} error={errs.trial} hint="Used when a plan doesn’t set its own trial length." /></section>
        <section className="space-y-4 rounded-card border border-line bg-surface p-5"><div className="flex items-center justify-between gap-4"><div><h2 className="text-card font-semibold">Maintenance mode</h2><p className="text-ink-2">Shows a banner in every restaurant, kitchen, counter, waiter and customer app. Ordering keeps working.</p></div><Switch checked={d.maintenance} label="Maintenance mode" onChange={(v) => setD({ ...d, maintenance: v })} /></div>
          <TextAreaField label="Banner message" value={d.maintenanceMessage} onChange={(e) => setD({ ...d, maintenanceMessage: e.target.value })} /></section>
      </div>
    </>
  );
}
