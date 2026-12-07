"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button, Skeleton, TextField } from "@repo/ui";
import { PasswordForm, PlatformBanner, PlatformMark, api, homeUrl, isAppUrl, usePlatform } from "@repo/live";

interface Auth { user: { name: string; role: string; mustChange?: boolean }; home: string }
const WHO: Record<string, string> = { admin: "restaurant dashboard", kitchen: "kitchen display", counter: "counter display", waiter: "waiter app", platform: "platform admin" };
function Form() {
  const q = useSearchParams(), next = q.get("next") ?? "", platform = usePlatform(), [email, setEmail] = useState(""), [pw, setPw] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [force, setForce] = useState<Auth | null>(null), [checking, setChecking] = useState(true);
  const go = (a: Auth) => { window.location.assign(next && isAppUrl(next) ? next : homeUrl(a.home)); };
  useEffect(() => { void (async () => { const r = await api<Auth>("/api/auth/me"); if (r.ok) { if (r.data.user.mustChange) setForce(r.data); else go(r.data); } setChecking(false); })(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const submit = async () => { setBusy(true); setErr(""); const r = await api<Auth>("/api/auth/login", { email, password: pw }); setBusy(false); if (!r.ok) return setErr(r.message); if (r.data.user.mustChange) setForce(r.data); else go(r.data); };
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-accent to-[#2d3a28] p-12 text-accent-ink lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="anim-drift absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" /><Link href="/" className="relative text-2xl font-semibold">{platform.name}</Link>
        <div className="relative"><h2 className="font-display text-5xl font-semibold leading-tight">One sign-in.<br />Every screen your team needs.</h2><p className="mt-4 max-w-sm opacity-85">Owners, managers, chefs, counter staff and waiters all sign in here and land on the screen built for their role.</p></div>
        <p className="relative text-sm opacity-70">Your session is protected by an HttpOnly cookie. No tokens are stored in your browser.</p>
      </aside>
      <main className="flex flex-col justify-center px-5 py-12 sm:px-12">
        <PlatformBanner /><div className="mx-auto w-full max-w-sm">
          <div className="mb-8 lg:hidden"><PlatformMark className="text-xl" /></div>
          {checking ? <Skeleton className="h-64" /> : force ? <><h1 className="font-display text-3xl font-semibold">Choose a new password</h1><p className="mb-6 mt-1 text-ink-2">Welcome, {force.user.name}.</p><PasswordForm forced onDone={() => go(force)} /></>
            : <form onSubmit={(e) => { e.preventDefault(); void submit(); }} className="space-y-4">
              <div><h1 className="font-display text-3xl font-semibold">Sign in</h1><p className="mt-1 text-ink-2">{next && isAppUrl(next) ? "Sign in to continue." : "to your fudoo workspace"}</p></div>
              <TextField label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              <TextField label="Password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
              {err && <p role="alert" className="rounded-field bg-bad-bg p-3 text-bad">{err}</p>}
              <Button variant="primary" type="submit" disabled={busy || !email || !pw} className="h-12 w-full justify-center">{busy ? "Signing in…" : "Sign in"}</Button>
              <div className="flex justify-between text-[13px]"><Link href="/forgot" className="font-semibold text-accent hover:underline">Forgot your password?</Link><Link href="/buy?mode=trial" className="font-semibold text-ink-2 hover:underline">Start a free trial</Link></div>
              <p className="border-t border-line pt-4 text-xs text-ink-2">After signing in you’ll be taken to the right screen for your role: {Object.values(WHO).join(", ")}.</p></form>}
        </div></main>
    </div>
  );
}
export default function LoginPage() { return <Suspense fallback={<div className="p-12"><Skeleton className="h-64" /></div>}><Form /></Suspense>; }
