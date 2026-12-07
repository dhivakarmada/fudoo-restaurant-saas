"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Menu, PanelLeftClose, Sun } from "lucide-react";
import { IconButton, Skeleton, ErrorState, Button, cn } from "@repo/ui";
import { AccountMenu, LoginGate, PlatformBanner, usePlatform } from "@repo/live";
import { NAV } from "@/lib/nav";
import { useStore } from "@/lib/store";
import { Toaster } from "./toaster";

function Frame({ children, logout, userName }: { children: React.ReactNode; logout: () => void; userName: string }) {
  const [collapsed, setCollapsed] = useState(false), [drawer, setDrawer] = useState(false), path = usePathname(), platform = usePlatform(), { loaded, error, load } = useStore();
  useEffect(() => setDrawer(false), [path]);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 8000); return () => clearInterval(t); }, [load]); // new sign-ups, payments and tickets appear without a refresh
  const theme = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === "dark" ? "light" : "dark"; };
  return (
    <div className="flex min-h-screen pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <aside aria-label="Primary" className={cn("z-50 flex h-screen w-62 flex-none flex-col border-r border-line bg-surface transition-[width,transform] duration-200", "fixed inset-y-0 left-0 -translate-x-full lg:sticky lg:top-0 lg:translate-x-0", drawer && "translate-x-0 shadow-pop", collapsed && "lg:w-18")}>
        <div className="flex h-16 items-center gap-2.5 px-5 text-base font-semibold"><span className="grid h-8 w-8 flex-none place-items-center rounded-field bg-accent text-accent-ink">{platform.name[0]?.toLowerCase()}</span><span className={cn(collapsed && "lg:hidden")}>{platform.name} <span className="text-xs font-normal text-ink-2">Platform</span></span></div>
        <nav className="flex-1 overflow-y-auto px-3 pb-2">{NAV.map((g) => <div key={g.label}><p className={cn("px-2 pb-1.5 pt-4 text-xs font-medium text-muted", collapsed && "lg:hidden")}>{g.label}</p>
          {g.items.map((i) => { const active = path === i.href; return (
            <Link key={i.href} href={i.href} title={i.label} aria-current={active ? "page" : undefined} className={cn("flex h-[38px] items-center gap-3 rounded-field px-2.5 text-sm font-medium transition-colors duration-150", active ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink", collapsed && "lg:justify-center lg:px-0")}>
              <i.icon size={18} strokeWidth={1.8} aria-hidden /><span className={cn(collapsed && "lg:hidden")}>{i.label}</span></Link>); })}</div>)}</nav>
        <div className="flex items-center gap-2.5 border-t border-line px-5 py-3"><span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-surface-2 text-xs font-semibold">PA</span><div className={cn("min-w-0 flex-1 leading-tight", collapsed && "lg:hidden")}><p className="truncate text-[13px] font-semibold">{userName}</p><p className="text-xs text-ink-2">Super admin</p></div><div className={cn(collapsed && "lg:hidden")}><AccountMenu name={userName} role="PLATFORM_ADMIN" logout={logout} compact /></div></div>
      </aside>
      {drawer && <div className="fixed inset-0 z-40 bg-black/35 lg:hidden" onClick={() => setDrawer(false)} aria-hidden />}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-[env(safe-area-inset-top)] z-30 flex h-16 items-center gap-3 border-b border-line bg-bg px-4 lg:px-8">
          <IconButton label="Open menu" onClick={() => setDrawer(true)} className="lg:hidden"><Menu size={18} /></IconButton>
          <IconButton label="Collapse sidebar" onClick={() => setCollapsed((c) => !c)} className="hidden lg:grid"><PanelLeftClose size={18} /></IconButton>
          <div className="flex-1" /><IconButton label="Toggle theme" onClick={theme}><Sun size={18} /></IconButton><IconButton label="Notifications"><Bell size={18} /></IconButton>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-[1440px] px-4 py-6 lg:px-8 lg:py-8">{!loaded ? <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div> : error ? <ErrorState title="Couldn’t load platform data" text={error}><Button variant="primary" onClick={() => void load()}>Try again</Button></ErrorState> : children}</main>
      </div>
      <Toaster />
    </div>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <LoginGate roles={["PLATFORM_ADMIN"]} appName="the platform admin">
      {({ user, logout }) => <><PlatformBanner /><Frame logout={logout} userName={user.name}>{children}</Frame></>}
    </LoginGate>
  );
}
