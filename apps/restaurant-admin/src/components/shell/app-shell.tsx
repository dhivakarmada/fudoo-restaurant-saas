"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Button, ErrorState, Skeleton } from "@repo/ui";
import { LoginGate, api } from "@repo/live";
import { useStore } from "@/lib/store";
import { AdminCtx } from "./admin-context";
import { BranchProvider } from "./branch-context";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { Toaster } from "./toaster";
import type { SessionUser } from "@repo/types";

function Announcements() {
  const [items, setItems] = useState<{ id: string; title: string; body: string }[]>([]), [hidden, setHidden] = useState<string[]>([]);
  useEffect(() => { const run = async () => { const r = await api<{ id: string; title: string; body: string }[]>("/api/announcements"); if (r.ok) setItems(r.data); }; void run(); const t = setInterval(run, 60000); return () => clearInterval(t); }, []);
  const shown = items.filter((a) => !hidden.includes(a.id));
  return <>{shown.map((a) => <p key={a.id} role="status" className="flex items-start justify-between gap-3 border-b border-line bg-info-bg px-4 py-2 text-[13px] text-info"><span><b>{a.title}.</b> {a.body}</span><button onClick={() => setHidden([...hidden, a.id])} aria-label="Dismiss" className="font-semibold">Dismiss</button></p>)}</>;
}
function Frame({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false), [drawer, setDrawer] = useState(false), path = usePathname(), { loaded, error, load } = useStore();
  useEffect(() => setDrawer(false), [path]);
  useEffect(() => { void load(); const t = setInterval(() => void load(), 10000); return () => clearInterval(t); }, [load]);
  if (!loaded) return <div className="mx-auto max-w-3xl space-y-4 p-8"><Skeleton className="h-10 w-64" /><Skeleton className="h-64" /></div>;
  if (error) return <div className="mx-auto max-w-xl p-8"><ErrorState title="Couldn’t load your restaurant" text={error}><Button variant="primary" onClick={() => void load()}>Try again</Button></ErrorState></div>;
  return (
    <BranchProvider>
      <div className="flex min-h-screen pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <Sidebar collapsed={collapsed} drawerOpen={drawer} onClose={() => setDrawer(false)} />
        {drawer && <div className="fixed inset-0 z-40 bg-black/35 lg:hidden" onClick={() => setDrawer(false)} aria-hidden />}
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onToggleSidebar={() => setCollapsed((c) => !c)} onOpenDrawer={() => setDrawer(true)} /><Announcements />
          <main className="mx-auto w-full min-w-0 max-w-[1440px] overflow-x-clip px-4 py-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
      <Toaster />
    </BranchProvider>
  );
}
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <LoginGate roles={["OWNER", "BRANCH_MANAGER"]} appName="the restaurant dashboard">
      {({ user, logout }: { user: SessionUser; logout: () => void }) => <AdminCtx.Provider value={{ user, logout }}><Frame>{children}</Frame></AdminCtx.Provider>}
    </LoginGate>
  );
}
