"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";
import { cn } from "@repo/ui";
import { AccountMenu, usePlatform } from "@repo/live";
import { visibleNav } from "@/lib/nav";
import { ROLE_LABEL, useStore } from "@/lib/store";
import { useAdmin } from "./admin-context";

export function Sidebar({ collapsed, drawerOpen, onClose }: { collapsed: boolean; drawerOpen: boolean; onClose: () => void }) {
  const path = usePathname(), { user, logout } = useAdmin(), tenant = useStore((s) => s.tenant), platform = usePlatform(), groups = visibleNav(user.role);
  return (
    <aside aria-label="Primary" className={cn("z-50 flex h-screen w-62 flex-none flex-col border-r border-line bg-surface transition-[width,transform] duration-200", "fixed inset-y-0 left-0 -translate-x-full lg:sticky lg:top-0 lg:translate-x-0", drawerOpen && "translate-x-0 shadow-pop", collapsed && "lg:w-18")}>
      <div className="flex h-16 items-center gap-2.5 px-5 text-base font-semibold"><span className="grid h-8 w-8 flex-none place-items-center rounded-field bg-accent text-accent-ink">{platform.name[0]?.toLowerCase()}</span><span className={cn("truncate", collapsed && "lg:hidden")}>{platform.name}</span></div>
      <nav className="flex-1 overflow-y-auto px-3 pb-2">{groups.map((g) => (
        <div key={g.label}><p className={cn("px-2 pb-1.5 pt-4 text-xs font-medium text-muted", collapsed && "lg:hidden")}>{g.label}</p>
          {g.items.map((i) => { const active = path === i.href, locked = i.feature && !tenant?.plan.features[i.feature]; return (
            <Link key={i.href} href={i.href} title={i.label} onClick={onClose} aria-current={active ? "page" : undefined} className={cn("flex h-[38px] items-center gap-3 rounded-field px-2.5 text-sm font-medium transition-colors duration-150", active ? "bg-accent-soft text-accent" : "text-ink-2 hover:bg-surface-2 hover:text-ink", collapsed && "lg:justify-center lg:px-0")}>
              <i.icon size={18} strokeWidth={1.8} aria-hidden /><span className={cn("flex-1", collapsed && "lg:hidden")}>{i.label}</span>{locked && <Lock size={13} aria-label="Not in your plan" className={cn("text-muted", collapsed && "lg:hidden")} />}</Link>); })}</div>))}</nav>
      <div className="flex items-center gap-2.5 border-t border-line px-5 py-3"><span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-surface-2 text-xs font-semibold">{user.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</span>
        <div className={cn("min-w-0 flex-1 leading-tight", collapsed && "lg:hidden")}><p className="truncate text-[13px] font-semibold">{user.name}</p><p className="truncate text-xs text-ink-2">{ROLE_LABEL[user.role as keyof typeof ROLE_LABEL] ?? user.role}</p></div>
        <div className={cn(collapsed && "lg:hidden")}><AccountMenu name={user.name} role={user.role} logout={logout} compact /></div></div>
    </aside>
  );
}
