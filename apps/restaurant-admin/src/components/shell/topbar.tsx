"use client";
import { Bell, Menu, PanelLeftClose, Sun } from "lucide-react";
import { IconButton } from "@repo/ui";
import { useBranch } from "./branch-context";

export function Topbar({ onToggleSidebar, onOpenDrawer }: { onToggleSidebar: () => void; onOpenDrawer: () => void }) {
  const { branchId, setBranchId, branches, canSeeAll, label } = useBranch();
  const toggleTheme = () => { const root = document.documentElement; root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark"; };
  return (
    <header className="sticky top-[env(safe-area-inset-top)] z-30 flex h-16 items-center gap-2 border-b border-line bg-bg px-3 sm:gap-3 lg:px-8">
      <IconButton label="Open menu" onClick={onOpenDrawer} className="lg:hidden"><Menu size={18} /></IconButton>
      <IconButton label="Collapse sidebar" onClick={onToggleSidebar} className="hidden lg:grid"><PanelLeftClose size={18} /></IconButton>
      <div className="min-w-0 flex-1" />
      <label htmlFor="branch" className="sr-only">Branch</label>
      {canSeeAll || branches.length > 1 ? (
        <select id="branch" value={branchId} onChange={(e) => setBranchId(e.target.value)} className="h-9 min-w-0 max-w-[150px] rounded-field border border-line bg-surface px-2.5 text-[13px] font-medium sm:max-w-[200px]">
          {canSeeAll && <option value="all">All branches</option>}{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
      ) : <span className="truncate rounded-field border border-line bg-surface px-2.5 py-2 text-[13px] font-medium">{label}</span>}
      <IconButton label="Toggle theme" onClick={toggleTheme}><Sun size={18} /></IconButton>
      <IconButton label="Notifications"><Bell size={18} /><span className="absolute right-2 top-2 h-2 w-2 rounded-full border-2 border-surface bg-bad" /></IconButton>
    </header>
  );
}
