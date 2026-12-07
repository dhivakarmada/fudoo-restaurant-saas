"use client";
import { useState } from "react";
import Link from "next/link";
import { Copy, KeyRound, MessageSquareText, Smartphone } from "lucide-react";
import { Button, KeyBoxes, TextField, cn } from "@repo/ui";
import { PlatformBanner, PlatformMark, api } from "@repo/live";

type Method = "code" | "phone" | "key";
const METHODS: { id: Method; icon: typeof KeyRound; title: string; text: string }[] = [
  { id: "code", icon: MessageSquareText, title: "I have a 6-digit code", text: "Owners: from the platform admin. Staff: from your owner or manager." },
  { id: "phone", icon: Smartphone, title: "Verify my mobile number", text: "Owners: confirm the number you registered with." },
  { id: "key", icon: KeyRound, title: "Use my recovery key", text: "Owners: the 16-character key you saved in Settings." },
];
function Done({ newKey }: { newKey?: string }) {
  const [copied, setCopied] = useState(false);
  return <div className="space-y-4"><p role="status" className="rounded-field bg-ok-bg p-4 font-semibold text-ok">Your password was changed. You’ve been signed out everywhere.</p>
    {newKey && <div className="space-y-3 rounded-card border border-warn bg-warn-bg p-4"><p className="font-semibold text-warn">Your recovery key changed. Save the new one now; it is shown only once.</p><KeyBoxes value={newKey.replace(/-/g, "")} readOnly label="Your new recovery key" /><p className="font-mono text-ink-2">{newKey}</p><Button onClick={() => { void navigator.clipboard?.writeText(newKey); setCopied(true); }}><Copy size={14} aria-hidden />{copied ? "Copied" : "Copy"}</Button></div>}
    <Link href="/login"><Button variant="primary" className="h-12 w-full justify-center">Back to sign in</Button></Link></div>;
}
export default function ForgotPage() {
  const [m, setM] = useState<Method>("code"), [email, setEmail] = useState(""), [code, setCode] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [phone, setPhone] = useState(""), [key, setKey] = useState(""), [ticket, setTicket] = useState(""), [stage, setStage] = useState<"form" | "phone" | "reset" | "done">("form"), [newKey, setNewKey] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const pick = (x: Method) => { setM(x); setErr(""); setStage("form"); setTicket(""); };
  const run = async (fn: () => Promise<string | void>) => { setBusy(true); setErr(""); const e = await fn(); setBusy(false); if (e) setErr(e); };
  const mismatch = pw !== pw2 ? "The two passwords don’t match." : "";
  const submitCode = () => run(async () => { if (mismatch) return mismatch; const r = await api("/api/auth/recover/code", { email, code, password: pw }); if (!r.ok) return r.message; setStage("done"); });
  const startPhone = () => run(async () => { const r = await api<{ ticket: string }>("/api/auth/recover/phone/start", { email }); if (!r.ok) return r.message; setTicket(r.data.ticket); setStage("phone"); });
  const verifyPhone = () => run(async () => { const r = await api("/api/auth/recover/phone/verify", { ticket, phone }); if (!r.ok) return r.message; setStage("reset"); });
  const resetPhone = () => run(async () => { if (mismatch) return mismatch; const r = await api("/api/auth/recover/reset", { ticket, password: pw }); if (!r.ok) return r.message; setStage("done"); });
  const submitKey = () => run(async () => { if (mismatch) return mismatch; const r = await api<{ newKey: string }>("/api/auth/recover/key", { email, key, password: pw }); if (!r.ok) return r.message; setNewKey(r.data.newKey); setStage("done"); });
  const pwFields = <><TextField label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 8 characters, with letters and numbers." /><TextField label="Repeat new password" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></>;
  return (
    <div className="min-h-screen"><PlatformBanner /><div className="mx-auto max-w-xl px-5 py-12">
      <PlatformMark className="mb-8 text-xl" /><h1 className="font-display text-4xl font-semibold">Forgot your password?</h1><p className="mb-6 mt-1 text-ink-2">Choose how you’d like to prove it’s you.</p>
      {stage !== "done" && <div role="tablist" aria-label="Recovery method" className="mb-6 grid gap-2 sm:grid-cols-3">{METHODS.map((x) => <button key={x.id} role="tab" aria-selected={m === x.id} onClick={() => pick(x.id)} className={cn("rounded-card border p-3 text-left transition-colors", m === x.id ? "border-accent bg-accent-soft" : "border-line bg-surface hover:bg-surface-2")}><x.icon size={18} className="mb-1 text-accent" aria-hidden /><p className="text-[13px] font-semibold">{x.title}</p><p className="mt-0.5 text-xs text-ink-2">{x.text}</p></button>)}</div>}
      <div className="rounded-card border border-line bg-surface p-5">
        {stage === "done" ? <Done newKey={newKey} /> : (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (m === "code") void submitCode(); else if (m === "key") void submitKey(); else if (stage === "form") void startPhone(); else if (stage === "phone") void verifyPhone(); else void resetPhone(); }}>
            {(m !== "phone" || stage === "form") && <TextField label="Your sign-in email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />}
            {m === "code" && <><TextField label="6-digit code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} hint="Works once and expires 15 minutes after it was issued." />{pwFields}</>}
            {m === "phone" && stage === "phone" && <TextField label="Registered mobile number" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} hint="The number you gave when you signed up (or updated in Security settings)." />}
            {m === "phone" && stage === "reset" && <><p className="rounded-field bg-ok-bg p-3 text-ok">Number confirmed. Choose a new password.</p>{pwFields}</>}
            {m === "key" && <><div><p className="mb-2 text-[13px] font-medium">Recovery key</p><KeyBoxes value={key} onChange={setKey} /></div>{pwFields}</>}
            {err && <p role="alert" className="rounded-field bg-bad-bg p-3 text-bad">{err}</p>}
            <Button variant="primary" type="submit" disabled={busy || !email.trim()} className="h-12 w-full justify-center">{busy ? "Please wait…" : m === "phone" && stage === "form" ? "Continue" : m === "phone" && stage === "phone" ? "Confirm number" : "Set new password"}</Button>
          </form>)}
      </div>
      <p className="mt-4 text-[13px] text-ink-2">Can’t use any of these? Ask the platform admin (owners) or your manager (staff) to issue a one-time code. <Link href="/login" className="font-semibold text-accent hover:underline">Back to sign in</Link></p>
    </div></div>
  );
}
