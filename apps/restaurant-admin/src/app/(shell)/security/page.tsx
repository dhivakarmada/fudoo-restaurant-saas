"use client";
import { useEffect, useState } from "react";
import { Copy, KeyRound, ShieldCheck, Smartphone } from "lucide-react";
import { Button, Dialog, KeyBoxes, PageHeader, TextField } from "@repo/ui";
import { PasswordForm, api } from "@repo/live";
import { toast } from "@/lib/toast";
import { useAdmin } from "@/components/shell/admin-context";

interface Sec { hasRecoveryKey: boolean; recoveryKeyAt: number | null; hasPhone: boolean }
export default function SecurityPage() {
  const { isOwner } = useAdmin(), [sec, setSec] = useState<Sec | null>(null), [done, setDone] = useState(false), [keyOpen, setKeyOpen] = useState(false), [pw, setPw] = useState(""), [key, setKey] = useState(""), [err, setErr] = useState(""), [saved, setSaved] = useState(false), [phoneOpen, setPhoneOpen] = useState(false), [phone, setPhone] = useState("");
  const load = async () => { const r = await api<Sec>("/api/account/security"); if (r.ok) setSec(r.data); };
  useEffect(() => { void load(); }, []);
  const makeKey = async () => { setErr(""); const r = await api<{ key: string }>("/api/account/recovery-key", { password: pw }); if (r.ok) { setKey(r.data.key); setPw(""); void load(); } else setErr(r.message); };
  const savePhone = async () => { setErr(""); const r = await api("/api/account/phone", { password: pw, phone }); if (r.ok) { toast("Recovery mobile number updated"); setPhoneOpen(false); setPw(""); setPhone(""); void load(); } else setErr(r.message); };
  const closeKey = () => { setKeyOpen(false); setKey(""); setPw(""); setErr(""); setSaved(false); };
  return (
    <>
      <PageHeader title="Security" description="Your password and ways to get back in if you forget it." />
      <div className="max-w-2xl space-y-6">
        <section className="rounded-card border border-line bg-surface p-5"><h2 className="mb-4 flex items-center gap-2 text-card font-semibold"><ShieldCheck size={18} className="text-accent" aria-hidden />Change password</h2>
          {done ? <p className="rounded-field bg-ok-bg p-3 text-ok">Your password was changed. Other devices were signed out.</p> : <PasswordForm onDone={() => { setDone(true); toast("Password changed"); }} />}</section>
        {isOwner && <>
          <section className="rounded-card border border-line bg-surface p-5"><h2 className="mb-1 flex items-center gap-2 text-card font-semibold"><KeyRound size={18} className="text-accent" aria-hidden />Recovery key</h2>
            <p className="text-ink-2">A 16-character key you keep safe (printed or in a password manager). If you forget your password, enter it on the sign-in help page. It works <b>once</b>: after use a new key is created automatically and shown to you.</p>
            <p className="mt-3">{sec?.hasRecoveryKey ? <>Status: <b className="text-ok">active</b>{sec.recoveryKeyAt ? ` since ${new Date(sec.recoveryKeyAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}` : ""}</> : <>Status: <b className="text-warn">not created yet</b></>}</p>
            <Button className="mt-3" variant={sec?.hasRecoveryKey ? "secondary" : "primary"} onClick={() => setKeyOpen(true)}>{sec?.hasRecoveryKey ? "Generate a new key" : "Create my recovery key"}</Button>{sec?.hasRecoveryKey && <p className="mt-2 text-xs text-ink-2">Generating a new key makes the old one stop working.</p>}</section>
          <section className="rounded-card border border-line bg-surface p-5"><h2 className="mb-1 flex items-center gap-2 text-card font-semibold"><Smartphone size={18} className="text-accent" aria-hidden />Recovery mobile number</h2>
            <p className="text-ink-2">If you forget your password, you can confirm this number to reset it. Keep it up to date. It is stored as a one-way hash and can’t be read back.</p><Button className="mt-3" onClick={() => { setPhoneOpen(true); setErr(""); }}>{sec?.hasPhone ? "Change mobile number" : "Add mobile number"}</Button></section>
          <section className="rounded-card border border-line bg-surface p-5"><h2 className="mb-1 text-card font-semibold">Other ways back in</h2><ul className="list-disc space-y-1 pl-5 text-ink-2"><li>Ask the platform admin for a one-time 6-digit backup code.</li><li>Staff who forget their password need a 6-digit code from you or their manager (Staff → Reset code).</li></ul></section></>}
      </div>
      <Dialog open={keyOpen} onClose={closeKey} title="Recovery key" footer={key ? <><Button onClick={() => { void navigator.clipboard?.writeText(key); toast("Copied"); }}><Copy size={14} aria-hidden />Copy</Button><Button variant="primary" disabled={!saved} onClick={closeKey}>Done</Button></> : <><Button onClick={closeKey}>Cancel</Button><Button variant="primary" disabled={!pw} onClick={makeKey}>Create key</Button></>}>
        {key ? <><p className="rounded-field bg-warn-bg p-3 text-warn">This is the only time it’s shown. Write it down or store it in a password manager.</p><KeyBoxes value={key.replace(/-/g, "")} readOnly label="Your new recovery key" /><p className="font-mono text-ink-2">{key}</p><label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I’ve saved this key somewhere safe</label></>
          : <TextField label="Confirm with your password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} error={err} />}
      </Dialog>
      <Dialog open={phoneOpen} onClose={() => setPhoneOpen(false)} title="Recovery mobile number" footer={<><Button onClick={() => setPhoneOpen(false)}>Cancel</Button><Button variant="primary" disabled={!pw || !phone} onClick={savePhone}>Save number</Button></>}>
        <TextField label="Mobile number" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /><TextField label="Confirm with your password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} error={err} />
      </Dialog>
    </>
  );
}
