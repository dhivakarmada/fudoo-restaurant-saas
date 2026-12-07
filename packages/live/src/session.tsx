"use client";
import { useCallback, useEffect, useState } from "react";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import type { Role, SessionUser, TenantInfo } from "@repo/types";
import { Button, Dialog, Skeleton, TextField } from "@repo/ui";
import { APP_URLS, api, homeUrl, loginUrl } from "./index";
import { PlatformBanner, PlatformMark, usePlatform } from "./platform";

interface Auth { user: SessionUser & { mustChange?: boolean }; tenant: TenantInfo | null; home: string }
export function useAuth() {
  const [auth, setAuth] = useState<Auth | null>(null), [ready, setReady] = useState(false);
  const refresh = useCallback(async () => { const r = await api<Auth>("/api/auth/me"); if (r.ok) setAuth(r.data); else if (r.status === 401) setAuth(null); setReady(true); }, []);
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh(), 15000); return () => clearInterval(t); }, [refresh]);
  const logout = async () => { await api("/api/auth/logout", {}); setAuth(null); window.location.replace(loginUrl()); };
  return { auth, ready, refresh, logout };
}
const Frame = ({ children }: { children: React.ReactNode }) => <div className="min-h-screen"><PlatformBanner /><div className="mx-auto flex max-w-sm flex-col gap-4 px-4 py-16"><PlatformMark className="text-xl" />{children}</div></div>;

/** Change-password form. `forced` is the first-sign-in case (temporary or reset password): no cancel. */
export function PasswordForm({ onDone, onCancel, forced }: { onDone: () => void; onCancel?: () => void; forced?: boolean }) {
  const [cur, setCur] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const submit = async () => {
    if (pw !== pw2) return setErr("The two new passwords don’t match."); setBusy(true); const r = await api("/api/account/password", { current: cur, next: pw }); setBusy(false);
    if (r.ok) onDone(); else setErr(r.message);
  };
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {forced && <p className="rounded-field bg-warn-bg p-3 text-warn">For your security, choose your own password before you continue.</p>}
      <TextField label={forced ? "Temporary or reset password" : "Current password"} type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} />
      <TextField label="New password" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} hint="At least 8 characters, with letters and numbers." />
      <TextField label="Repeat new password" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
      {err && <p role="alert" className="text-bad">{err}</p>}
      <div className="flex gap-2">{onCancel && <Button type="button" onClick={onCancel}>Cancel</Button>}<Button variant="primary" type="submit" disabled={busy || !cur || !pw || !pw2} className="flex-1 justify-center">{busy ? "Saving…" : "Set new password"}</Button></div>
    </form>
  );
}
export interface GateCtx { user: SessionUser; tenant: TenantInfo | null; logout: () => void; home: string }
/** The front door for every app: not signed in → the one shared sign-in page; wrong role → pointed to their own workspace; blocked workspace → explained. The server re-checks everything. */
export function LoginGate({ roles, appName, children }: { roles: Role[]; appName: string; children: (c: GateCtx) => React.ReactNode }) {
  const { auth, ready, refresh, logout } = useAuth(), platform = usePlatform();
  useEffect(() => { if (ready && !auth) window.location.replace(loginUrl(window.location.href)); }, [ready, auth]);
  if (!ready || !auth) return <Frame><Skeleton className="h-10" /><Skeleton className="h-40" /></Frame>;
  if (auth.user.mustChange) return <Frame><div className="rounded-card border border-line bg-surface p-6"><h1 className="mb-4 text-section font-semibold">Choose a new password</h1><PasswordForm forced onDone={() => void refresh()} /></div><button onClick={() => void logout()} className="text-[13px] font-semibold text-ink-2">Sign out</button></Frame>;
  if (!roles.includes(auth.user.role)) return <Frame><div className="rounded-card border border-line bg-surface p-6"><h1 className="text-section font-semibold">This isn’t your workspace</h1><p className="mt-1 text-ink-2">Your account ({auth.user.role.replace("_", " ").toLowerCase()}) can’t use {appName}.</p><div className="mt-4 flex gap-2"><a href={homeUrl(auth.home)}><Button variant="primary">Go to my workspace</Button></a><Button onClick={() => void logout()}>Sign out</Button></div></div></Frame>;
  if (auth.tenant?.blocked) return <Frame><div role="alert" className="rounded-card border border-bad bg-bad-bg p-6 text-bad"><h1 className="text-section font-semibold">Workspace unavailable</h1><p className="mt-1">{auth.tenant.blocked}</p><p className="mt-2 text-xs">Contact {platform.name} support{platform.supportEmail ? `: ${platform.supportEmail}` : ""}.</p><Button className="mt-4" onClick={() => void logout()}>Sign out</Button></div></Frame>;
  return <><PlatformBanner />{children({ user: auth.user, tenant: auth.tenant, logout: () => void logout(), home: auth.home })}</>;
}
/** Account button for app headers: change password, jump to other apps you may use, sign out. */
export function AccountMenu({ name, role, logout, compact }: { name: string; role: string; logout: () => void; compact?: boolean }) {
  const [open, setOpen] = useState(false), [pw, setPw] = useState(false), [done, setDone] = useState(false);
  const apps = role === "OWNER" || role === "BRANCH_MANAGER" ? [["Dashboard", APP_URLS.admin], ["Kitchen display", APP_URLS.kitchen], ["Counter display", APP_URLS.counter], ["Waiter app", APP_URLS.waiter]] : [];
  return (
    <div className="relative">
      <button onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" className="flex h-11 items-center gap-2 rounded-field border border-line px-3 text-[13px] font-semibold"><ShieldCheck size={16} aria-hidden />{!compact && <span className="hidden lg:inline">{name}</span>}</button>
      {open && <><div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden /><div role="menu" className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-card border border-line bg-surface text-ink shadow-pop">
        <p className="border-b border-line px-4 py-3 text-[13px] font-semibold">{name}<span className="block text-xs font-normal text-ink-2">{role.replace("_", " ").toLowerCase()}</span></p>
        {apps.map(([l, u]) => <a key={l} role="menuitem" href={u} target="_blank" rel="noreferrer" className="block px-4 py-2.5 text-[13px] hover:bg-surface-2">Open {l}</a>)}
        <button role="menuitem" onClick={() => { setOpen(false); setPw(true); setDone(false); }} className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[13px] hover:bg-surface-2"><KeyRound size={14} aria-hidden />Change password</button>
        <button role="menuitem" onClick={logout} className="flex w-full items-center gap-2 border-t border-line px-4 py-2.5 text-left text-[13px] hover:bg-surface-2"><LogOut size={14} aria-hidden />Sign out</button></div></>}
      <Dialog open={pw} onClose={() => setPw(false)} title="Change password">{done ? <><p className="rounded-field bg-ok-bg p-3 text-ok">Your password was changed.</p><Button variant="primary" onClick={() => setPw(false)}>Done</Button></> : <PasswordForm onDone={() => setDone(true)} onCancel={() => setPw(false)} />}</Dialog>
    </div>
  );
}
